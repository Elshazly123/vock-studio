import {getCurrentUser} from "@/lib/session";
import {buildStudioManagerReport} from "@/lib/studio-manager-data";
import {assistantJson,readAssistantInput} from "@/lib/ai-assistant-http";
import {managerReportAllowed,parseAssistantInput,type ManagerTopic} from "@/lib/ai-assistant-policy";
import {takePublicLimit} from "@/lib/public-limits";
import {getAiControl,recordAiUsage} from "@/lib/ai-foundation-store";
import {allowedTopic,scopedManagerReportControl} from "@/lib/ai-foundation-policy";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 try{
  const user=await getCurrentUser();if(!user||!managerReportAllowed(user))return assistantJson({error:"forbidden"},403);
  let input;try{input=parseAssistantInput(await readAssistantInput(request),"manager")}catch{return assistantJson({error:"invalid_request"},400)}
  if(!input)return assistantJson({error:"invalid_request"},400);
  if(!await takePublicLimit("assistant-owner",user.id,15))return assistantJson({error:"rate_limit"},429);
  const topic=input.topic as ManagerTopic,control=scopedManagerReportControl(await getAiControl(),user);
  if(!allowedTopic(control,"owner",topic)){await recordAiUsage("owner",topic,"disabled");return assistantJson({error:"disabled"},403)}
  // Phase 12.2 is deterministic and local: no paid model, external transport or business writes.
  const report=await buildStudioManagerReport(control,topic,input.locale);
  // If permissions were edited while the report ran, never send a stale privileged report.
  const actor=await getCurrentUser();
  if(!actor||actor.id!==user.id||!managerReportAllowed(actor))return assistantJson({error:"permissions_changed"},409);
  const latest=scopedManagerReportControl(await getAiControl(),actor);
  if(latest.version!==control.version||JSON.stringify(latest.managerTopics)!==JSON.stringify(control.managerTopics)||!allowedTopic(latest,"owner",topic))return assistantJson({error:"permissions_changed"},409);
  await recordAiUsage("owner",topic,report.unavailable.length&&report.sections.length===0?"unavailable":"local");
  return assistantJson(report);
 }catch{return assistantJson({error:"unavailable"},503)}
}
