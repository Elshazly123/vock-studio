import {prisma} from "./prisma";
import {serializable} from "./booking-rules";
import {getAiControl} from "./ai-foundation-store";
import {allowedTopic,type Control} from "./ai-foundation-policy";
import {loadBulbulSnapshot,managerPeriods} from "./studio-manager-data";
import {reportScopes,type ManagerModule} from "./studio-manager-policy";
import {buildGoalViews,goalModule,nextTask,successfulModules,type CoreCommand} from "./bulbul-core-policy";
import type {Prisma} from "@prisma/client";
type Actor={id:string;sessionVersion:number};
class ScopeChanged extends Error{}
const sameControl=(a:Control,b:Control)=>a.version===b.version&&a.managerEnabled===b.managerEnabled&&JSON.stringify(a.managerTopics)===JSON.stringify(b.managerTopics);
async function assertOwner(tx:Prisma.TransactionClient,actor:Actor,initial:Control){
 const [u,c]=await Promise.all([
  tx.teamMember.findUnique({where:{id:actor.id},select:{isOwner:true,sessionVersion:true,mustChangePassword:true,lockedUntil:true}}),
  tx.aiControl.findUnique({where:{id:"main"},select:{managerEnabled:true,customerEnabled:true,managerTopics:true,customerTopics:true,modelMonthlyLimit:true,version:true}})
 ]);
 if(!u?.isOwner||u.sessionVersion!==actor.sessionVersion||u.mustChangePassword||(u.lockedUntil&&u.lockedUntil>new Date())||!c||!sameControl(initial,c)||!allowedTopic(c,"owner","overview"))throw new ScopeChanged();
 return reportScopes(c,"overview");
}
export async function runBulbulCore(actor:Actor,command:CoreCommand){
 const initial=await getAiControl();
 if(!allowedTopic(initial,"owner","overview"))return {status:403,data:{error:"disabled"}};
 try{
  if(command.action==="scan"){
   const now=new Date(),{scopes,report,data}=await loadBulbulSnapshot(initial,command.locale,now),healthy=successfulModules(report),period=report.day.slice(0,7);
   return await serializable(async tx=>{
    await assertOwner(tx,actor,initial);
    if(managerPeriods(new Date()).day!==report.day)throw new ScopeChanged();
    const existing=await tx.bulbulTask.findMany({where:{module:{in:healthy}}});
    const today=await tx.bulbulDaily.findMany({where:{day:report.day,module:{in:healthy}}});
    if(today.some(x=>x.checkedAt>=now)||existing.some(x=>x.lastChecked>=now))throw new ScopeChanged();
    for(const module of healthy){
     const alerts=report.alerts.filter(a=>a.module===module),known=existing.filter(x=>x.module===module);
     let cleared=0;
     for(const alert of alerts){
      const prior=known.find(x=>x.key===alert.id),next=nextTask(prior,alert,now);
      if(!next)continue;
      if(prior)await tx.bulbulTask.update({where:{key:alert.id},data:next});
      else await tx.bulbulTask.create({data:{key:alert.id,module,...next}});
     }
     for(const old of known){
      if(alerts.some(a=>a.id===old.key))continue;
      const next=nextTask(old,undefined,now);
      if(next){await tx.bulbulTask.update({where:{key:old.key},data:next});cleared++}
     }
     const counts={urgent:alerts.filter(a=>a.severity==="urgent").length,today:alerts.filter(a=>a.severity==="today").length,watch:alerts.filter(a=>a.severity==="watch").length};
     await tx.bulbulDaily.upsert({where:{day_module:{day:report.day,module}},create:{day:report.day,module,checkedAt:now,...counts,cleared},update:{checkedAt:now,...counts,cleared:{increment:cleared}}});
    }
    const [goals,tasks,history]=await Promise.all([
     tx.bulbulGoal.findMany({where:{period},select:{key:true,target:true,version:true}}),
     tx.bulbulTask.findMany({where:{module:{in:scopes}},orderBy:[{lastSeen:"desc"},{key:"asc"}],select:{key:true,module:true,severity:true,status:true,occurrences:true,firstSeen:true,lastSeen:true,lastChecked:true,reviewedAt:true,clearedAt:true,version:true}}),
     tx.bulbulDaily.findMany({where:{module:{in:scopes},day:{gte:new Date(Date.parse(report.day+"T00:00:00Z")-13*86400000).toISOString().slice(0,10),lte:report.day}},orderBy:[{day:"desc"},{module:"asc"}],take:84})
    ]);
    // No customer identifiers, notes, model calls, or operational writes.
    return {status:200,data:{day:report.day,asOf:report.asOf,period,goals:buildGoalViews(scopes,data,goals,command.locale),tasks:tasks.map(t=>({...t,available:healthy.includes(t.module as ManagerModule),alert:report.alerts.find(a=>a.id===t.key)??null})),history,unavailable:report.unavailable,scopes,modelCalls:0}};
   });
  }
  return await serializable(async tx=>{
   const scopes=await assertOwner(tx,actor,initial),now=new Date();
   if(command.action==="goal"){
    const module=goalModule(command.key);
    if(!module||!scopes.includes(module)||command.period!==managerPeriods(now).day.slice(0,7))return {status:409,data:{error:"scope_changed"}};
    const where={period_key:{period:command.period,key:command.key}};
    const old=await tx.bulbulGoal.findUnique({where});
    if((old?.version??null)!==command.version)return {status:409,data:{error:"conflict"}};
    if(old)await tx.bulbulGoal.update({where,data:{target:command.target,updatedBy:actor.id,updatedAt:now,version:{increment:1}}});
    else await tx.bulbulGoal.create({data:{period:command.period,key:command.key,target:command.target,updatedBy:actor.id,updatedAt:now}});
   }else{
    const old=await tx.bulbulTask.findUnique({where:{key:command.key}});
    if(!old||!scopes.includes(old.module as ManagerModule)||old.status!=="open"||old.version!==command.version)return {status:409,data:{error:"conflict"}};
    // Reviewed is acknowledgement, never clearance or approval to perform an external action.
    await tx.bulbulTask.update({where:{key:old.key},data:{status:"reviewed",reviewedAt:now,reviewedBy:actor.id,version:{increment:1}}});
   }
   return {status:200,data:{ok:true}};
  });
 }catch(error){if(error instanceof ScopeChanged)return {status:409,data:{error:"scope_changed"}};throw error}
}
