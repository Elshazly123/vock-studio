import {getCurrentUser} from "@/lib/session";
import {managerSnapshot,managerAnswer} from "@/lib/ai-assistant-data";
import {getModelAdvice} from "@/lib/ai-assistant-gateway";
import {assistantJson,readAssistantInput} from "@/lib/ai-assistant-http";
import {managerAllowed,parseAssistantInput,type ManagerTopic} from "@/lib/ai-assistant-policy";
import {takePublicLimit} from "@/lib/public-limits";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 try{
  const user=await getCurrentUser();if(!user||!managerAllowed(user))return assistantJson({error:"forbidden"},403);
  let input;try{input=parseAssistantInput(await readAssistantInput(request),"manager")}catch{return assistantJson({error:"invalid_request"},400)}
  if(!input)return assistantJson({error:"invalid_request"},400);
  if(!await takePublicLimit("assistant-owner",user.id,15))return assistantJson({error:"rate_limit"},429);
  const snapshot=await managerSnapshot(),topic=input.topic as ManagerTopic;
  const answer=managerAnswer(topic,input.locale,snapshot);
  const advice=await getModelAdvice({audience:"owner",topic,locale:input.locale,facts:snapshot},request.headers.get("x-vercel-oidc-token"));
  return assistantJson({...answer,...advice});
 }catch{return assistantJson({error:"unavailable"},503)}
}
