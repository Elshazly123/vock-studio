import {randomUUID} from "node:crypto";
import {serializable,studioToday} from "./booking-rules";
import {reportScopes,type ManagerModule} from "./studio-manager-policy";
import {teamSelect} from "./auth";
import {activeWorkStates,canVerifyCompletion,canWork,dateWithin,scheduleConfigured,SOURCE_MAX_AGE_MS,workModules,workTransition,type OperationCommand} from "./bulbul-operations-policy";
import type {Prisma} from "@prisma/client";
type Actor={id:string;sessionVersion:number};
const err=(status:number,error:string)=>({status,data:{error}});
const ok=(data:unknown)=>({status:200,data});
const live=(now:Date)=>({mustChangePassword:false,OR:[{lockedUntil:null},{lockedUntil:{lte:now}}]});
const personSelect={id:true,name:true,isOwner:true,canBookings:true,canQuotations:true} as const;
const validActor=async(tx:Prisma.TransactionClient,actor:Actor,now:Date)=>tx.teamMember.findFirst({where:{id:actor.id,sessionVersion:actor.sessionVersion,...live(now)},select:teamSelect});
async function event(tx:Prisma.TransactionClient,assignment:{id:string;assigneeId:string;dueDay:string},actorId:string,kind:string,now:Date){
 await tx.bulbulAssignmentEvent.create({data:{id:randomUUID(),assignmentId:assignment.id,actorId,event:kind,assigneeId:assignment.assigneeId,dueDay:assignment.dueDay,createdAt:now}});
}
export async function runBulbulOperations(session:Actor,command:OperationCommand){
 return serializable(async tx=>{
  const now=new Date(),today=studioToday(),user=await validActor(tx,session,now);
  if(!user||workModules(user).length===0)return err(403,"forbidden");
  const policy=await tx.aiControl.findUnique({where:{id:"main"},select:{managerEnabled:true,customerEnabled:true,managerTopics:true,customerTopics:true,modelMonthlyLimit:true,version:true}});
  if(!policy)return err(503,"unavailable");
  const scope=reportScopes(policy,"overview").filter(m=>workModules(user).includes(m));
  if(command.action==="view"){
   const where={module:{in:scope},...(user.isOwner?{}:{assigneeId:user.id})};
   const [active,history,people,cfg,runs,tasks,latestReads]=await Promise.all([
    tx.bulbulAssignment.findMany({where:{...where,status:{in:[...activeWorkStates]}},orderBy:[{dueDay:"asc"},{createdAt:"asc"}],take:100}),
    tx.bulbulAssignment.findMany({where:{...where,status:{in:["completed","cancelled"]}},orderBy:{updatedAt:"desc"},take:25}),
    user.isOwner?tx.teamMember.findMany({where:live(now),select:personSelect,orderBy:{name:"asc"},take:100}):Promise.resolve([]),
    user.isOwner?tx.bulbulScheduleControl.findUnique({where:{id:"main"}}):Promise.resolve(null),
    user.isOwner?tx.bulbulScheduleRun.findMany({orderBy:{slot:"desc"},take:12}):Promise.resolve([]),
    user.isOwner?tx.bulbulTask.findMany({where:{module:{in:scope}},select:{key:true,module:true,status:true,occurrences:true,severity:true,lastChecked:true,version:true}}):Promise.resolve([]),
    user.isOwner?Promise.all(scope.map(module=>tx.bulbulDaily.findFirst({where:{module},orderBy:{checkedAt:"desc"},select:{module:true,checkedAt:true}}))):Promise.resolve([])
   ]);
   const rows=[...active,...history],audit=user.isOwner&&rows.length?await tx.bulbulAssignmentEvent.findMany({where:{assignmentId:{in:rows.map(r=>r.id)}},orderBy:{createdAt:"desc"},take:200,select:{id:true,assignmentId:true,actorId:true,event:true,assigneeId:true,dueDay:true,createdAt:true}}):[];
   // Candidate assignment absence is checked against the entire current rule cycle, not just the bounded history page.
   const currentCycles=user.isOwner?await tx.bulbulAssignment.findMany({where:{OR:tasks.map(t=>({taskKey:t.key,occurrence:t.occurrences}))},select:{taskKey:true,occurrence:true,status:true,version:true}}):[];
   const candidates=user.isOwner?tasks.filter(task=>task.status!=="cleared"&&now.getTime()-task.lastChecked.getTime()<=SOURCE_MAX_AGE_MS).flatMap(task=>{
    const existing=currentCycles.find(r=>r.taskKey===task.key&&r.occurrence===task.occurrences);
    return existing&&existing.status!=="cancelled"?[]:[{...task,replaceVersion:existing?.version??null}];
   }):[];
   return ok({owner:user.isOwner,today,scope,people:people.map(p=>({...p,allowed:workModules(p).filter(m=>scope.includes(m))})),candidates,assignments:rows.map(r=>{
    const task=tasks.find(t=>t.key===r.taskKey),read=latestReads.find(x=>x?.module===r.module);
    return {id:r.id,taskKey:r.taskKey,occurrence:r.occurrence,module:r.module,assigneeId:r.assigneeId,dueDay:r.dueDay,status:r.status,createdAt:r.createdAt,updatedAt:r.updatedAt,submittedAt:r.submittedAt,version:r.version,
     mine:r.assigneeId===user.id,canComplete:user.isOwner&&r.status==="submitted"&&canVerifyCompletion(task??null,r,read?.checkedAt??null,now),
     events:user.isOwner?audit.filter(e=>e.assignmentId===r.id).slice(0,8):[]};
   }),scheduler:user.isOwner?{configured:scheduleConfigured(process.env),enabled:cfg?.enabled??false,version:cfg?.version??null,policyEnabled:scope.length>0,runs}:null});
  }
  if(command.action==="toggle"){
   if(!user.isOwner||command.enabled&&(!scheduleConfigured(process.env)||scope.length===0))return err(403,"forbidden");
   const result=await tx.bulbulScheduleControl.updateMany({where:{id:"main",version:command.version},data:{enabled:command.enabled,updatedAt:now,updatedBy:user.id,version:{increment:1}}});
   return result.count===1?ok({ok:true}):err(409,"conflict");
  }
  if(command.action==="assign"){
   if(!user.isOwner||!dateWithin(command.dueDay,today))return err(403,"forbidden");
   const [task,assignee,existing]=await Promise.all([
    tx.bulbulTask.findUnique({where:{key:command.taskKey}}),
    tx.teamMember.findFirst({where:{id:command.assigneeId,...live(now)},select:personSelect}),
    tx.bulbulAssignment.findUnique({where:{taskKey_occurrence:{taskKey:command.taskKey,occurrence:command.occurrence}}})
   ]);
   if(!task||!assignee||!canWork(assignee,scope,task.module)||task.status==="cleared"||task.occurrences!==command.occurrence||task.version!==command.taskVersion||now.getTime()-task.lastChecked.getTime()>SOURCE_MAX_AGE_MS)return err(409,"conflict");
   if((existing?.version??null)!==command.replaceVersion||existing&&existing.status!=="cancelled")return err(409,"conflict");
   if(await tx.bulbulAssignment.count({where:{status:{in:[...activeWorkStates]}}})>=100)return err(409,"limit");
   const data={assigneeId:assignee.id,dueDay:command.dueDay,status:"assigned",approvedBy:user.id,updatedAt:now,submittedAt:null,decidedAt:null,decidedBy:null};
   const row=existing?await tx.bulbulAssignment.update({where:{id:existing.id},data:{...data,version:{increment:1}}}):await tx.bulbulAssignment.create({data:{id:randomUUID(),taskKey:task.key,occurrence:task.occurrences,module:task.module,createdAt:now,...data}});
   await event(tx,row,user.id,"approved_assignment",now);
   return ok({ok:true});
  }
  const row=await tx.bulbulAssignment.findUnique({where:{id:command.id}});
  if(!row||!canWork(user,scope,row.module)||(!user.isOwner&&row.assigneeId!==user.id))return err(403,"forbidden");
  if(row.version!==command.version)return err(409,"conflict");
  const mine=row.assigneeId===user.id;
  let verified=false;
  if(command.action==="complete"&&user.isOwner){
   const [task,latest]=await Promise.all([tx.bulbulTask.findUnique({where:{key:row.taskKey}}),tx.bulbulDaily.findFirst({where:{module:row.module},orderBy:{checkedAt:"desc"},select:{checkedAt:true}})]);
   verified=canVerifyCompletion(task,row,latest?.checkedAt??null,now);
  }
  const transition=workTransition(row.status,command.action,user.isOwner,mine,verified);
  if(!transition)return err(409,"transition");
  const data:Prisma.BulbulAssignmentUpdateInput={status:transition.status,updatedAt:now,version:{increment:1}};
  if(command.action==="submit")data.submittedAt=now;
  if(command.action==="return"){data.submittedAt=null;data.decidedAt=now;data.decidedBy=user.id}
  if(command.action==="complete"||command.action==="cancel"){data.decidedAt=now;data.decidedBy=user.id}
  const updated=await tx.bulbulAssignment.update({where:{id:row.id},data});
  await event(tx,updated,user.id,transition.event,now);
  return ok({ok:true});
 });
}
