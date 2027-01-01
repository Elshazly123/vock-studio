import {randomUUID} from "node:crypto";
import {prisma} from "./prisma";
import {managerAllowed} from "./ai-assistant-policy";
import {serializable} from "./booking-rules";
import {unstable_cache,revalidateTag} from "next/cache";
import {getCurrentUser} from "./session";
import {parseControlCommand,permittedModelCalls,type Audience,type Topic} from "./ai-foundation-policy";
import {takePublicLimit} from "./public-limits";
export async function getAiControl(){
 const row=await prisma.aiControl.findUnique({where:{id:"main"},select:{managerEnabled:true,customerEnabled:true,managerTopics:true,customerTopics:true,modelMonthlyLimit:true,version:true}});
 if(!row)throw Error("AI policy unavailable");
 return row;
}
const publicVisible=unstable_cache(async()=>{const row=await prisma.aiControl.findUnique({where:{id:"main"},select:{customerEnabled:true}});return row?.customerEnabled===true},["ai-public-visible"],{revalidate:30,tags:["vock.ai.visibility"]});
export async function getPublicAssistantVisible(){try{return await publicVisible()}catch{return false}}
export type UsageOutcome="local"|"ai"|"unavailable"|"disabled"|"model_reserved";
export async function recordAiUsage(audience:Audience,topic:Topic,outcome:UsageOutcome){
 const now=new Date(),hour=new Date(Math.floor(now.getTime()/3600000)*3600000);
 // No raw prompts, model content, IP, cookie, or customer identifier.
 await prisma.$executeRaw`INSERT INTO public."AiUsageHour" (hour,audience,topic,outcome,hits) VALUES (${hour},${audience},${topic},${outcome},1)
 ON CONFLICT(hour,audience,topic,outcome) DO UPDATE SET hits="AiUsageHour".hits+1`;
 // At most 500 old rollups per accepted request, sampled to avoid noisy cleanup.
 if(Math.random()<0.02)await prisma.$executeRaw`DELETE FROM public."AiUsageHour" WHERE (hour,audience,topic,outcome) IN (SELECT hour,audience,topic,outcome FROM public."AiUsageHour" WHERE hour<${new Date(now.getTime()-30*86400000)} ORDER BY hour LIMIT 500)`.catch(()=>{});
}
async function owner(){const user=await getCurrentUser();if(!user||!managerAllowed(user))throw Error("forbidden");return user}
export async function getAiControlView(){
 await owner();
 const [control,usage,pending,decided,lastSettings]=await Promise.all([
  getAiControl(),
  prisma.aiUsageHour.groupBy({by:["audience","outcome"],where:{hour:{gte:new Date(Date.now()-30*86400000)},NOT:{outcome:{startsWith:"quality_"}}},_sum:{hits:true}}),
  prisma.aiApproval.findMany({where:{status:"pending"},orderBy:[{requestedAt:"desc"},{id:"desc"}],take:25,select:{id:true,kind:true,status:true,requestedAt:true,decidedAt:true}}),
  prisma.aiApproval.findMany({where:{status:{not:"pending"}},orderBy:[{requestedAt:"desc"},{id:"desc"}],take:25,select:{id:true,kind:true,status:true,requestedAt:true,decidedAt:true}}),
  prisma.aiControl.findUnique({where:{id:"main"},select:{updatedAt:true,updatedBy:true}})
 ]);
 const reviews=[...pending,...decided];
 // Do not widen the existing append-only AccountAudit table privileges. The UI
 // derives recent review events from AI-specific records and the latest setting.
 const events=reviews.flatMap(x=>[{event:"ai.review.requested",createdAt:x.requestedAt},...(x.decidedAt?[{event:x.status==="approved"?"ai.review.approved":"ai.review.rejected",createdAt:x.decidedAt}]:[])]);
 if(lastSettings?.updatedBy)events.push({event:"ai.settings.updated",createdAt:lastSettings.updatedAt});
 events.sort((a,b)=>b.createdAt.getTime()-a.createdAt.getTime());
 return {control,modelCallsAllowed:permittedModelCalls(control,process.env),usage:usage.map(x=>({audience:x.audience,outcome:x.outcome,hits:x._sum.hits??0})),approvals:reviews.map(x=>({...x,requestedAt:x.requestedAt.toISOString(),decidedAt:x.decidedAt?.toISOString()??null})),events:events.slice(0,20).map(x=>({...x,createdAt:x.createdAt.toISOString()}))};
}
export async function applyAiControl(value:unknown){
 const user=await owner();const cmd=parseControlCommand(value);
 if(!cmd)return "invalid";
 if(!await takePublicLimit("ai-control-owner",user.id,12))return "limited";
 // All commands are fixed, bounded, and only touch AI-specific control/review records.
 // Approval never runs business actions: no Booking/Price/Payment/WhatsApp writes.
 if(cmd.action==="settings"){
 const result=await prisma.$transaction(async tx=>{
  const updated=await tx.aiControl.updateMany({where:{id:"main",version:cmd.version},data:{managerEnabled:cmd.managerEnabled,customerEnabled:cmd.customerEnabled,managerTopics:cmd.managerTopics,customerTopics:cmd.customerTopics,version:{increment:1},updatedAt:new Date(),updatedBy:user.id}});
  if(updated.count!==1)return "conflict";
  await tx.accountAudit.create({data:{event:"ai.settings.updated",actorId:user.id,memberId:user.id}});
  return "ok"
 });
 if(result==="ok")revalidateTag("vock.ai.visibility");return result;
 }
 if(cmd.action==="request")return serializable(async tx=>{
  // The cap and insert are serialized; a flood cannot produce unlimited pending reviews.
  if(await tx.aiApproval.count({where:{status:"pending"}})>=25)return "limited";
  await tx.aiApproval.create({data:{id:randomUUID(),kind:cmd.kind,requestedBy:user.id}});
  await tx.accountAudit.create({data:{event:"ai.review.requested",actorId:user.id,memberId:user.id}});
  return "ok"
 });
 return prisma.$transaction(async tx=>{
  const updated=await tx.aiApproval.updateMany({where:{id:cmd.id,status:"pending"},data:{status:cmd.decision,decidedAt:new Date(),decidedBy:user.id}});
  if(updated.count!==1)return "conflict";
  await tx.accountAudit.create({data:{event:cmd.decision==="approved"?"ai.review.approved":"ai.review.rejected",actorId:user.id,memberId:user.id}});
  return "ok"
 });
}
