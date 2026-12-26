import {customerAnswer} from "@/lib/ai-assistant-data";
import {getModelAdvice} from "@/lib/ai-assistant-gateway";
import {assistantJson,readAssistantInput} from "@/lib/ai-assistant-http";
import {parseAssistantInput,type CustomerTopic} from "@/lib/ai-assistant-policy";
import {limitIp,takePublicLimit} from "@/lib/public-limits";
import {getAiControl,recordAiUsage} from "@/lib/ai-foundation-store";
import {allowedTopic,permittedModelCalls} from "@/lib/ai-foundation-policy";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 let input;try{input=parseAssistantInput(await readAssistantInput(request),"customer")}catch{return assistantJson({error:"invalid_request"},400)}
 if(!input)return assistantJson({error:"invalid_request"},400);
 try{
  if(!await limitIp("assistant-customer",8)||!await takePublicLimit("assistant-customer-global","global",120))return assistantJson({error:"rate_limit"},429);
  const topic=input.topic as CustomerTopic;
  const control=await getAiControl();
  if(!allowedTopic(control,"customer",topic)){await recordAiUsage("customer",topic,"disabled");return assistantJson({error:"disabled"},403)}
  const answer=await customerAnswer(topic,input.locale);
  // Only the recognised topic crosses the model boundary; pricing and all
  // customer-facing links are constructed by this server, never by the model.
  const advice=await getModelAdvice({audience:"customer",topic,locale:input.locale,facts:{}},request.headers.get("x-vercel-oidc-token"),permittedModelCalls(control,process.env));
  await recordAiUsage("customer",topic,advice.mode);
  return assistantJson({...answer,...advice});
 }catch{return assistantJson({error:"unavailable"},503)}
}
