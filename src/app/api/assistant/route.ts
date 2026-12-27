import {customerAnswer,customerRecommendation} from "@/lib/ai-assistant-data";
import {assistantJson,readAssistantInput} from "@/lib/ai-assistant-http";
import {parseSalesRequest,requestTopic} from "@/lib/sales-assistant-policy";
import {limitIp,takePublicLimit} from "@/lib/public-limits";
import {getAiControl,recordAiUsage} from "@/lib/ai-foundation-store";
import {allowedTopic} from "@/lib/ai-foundation-policy";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 let input;try{input=parseSalesRequest(await readAssistantInput(request))}catch{return assistantJson({error:"invalid_request"},400)}
 if(!input)return assistantJson({error:"invalid_request"},400);
 try{
  if(!await limitIp("assistant-customer",8)||!await takePublicLimit("assistant-customer-global","global",120))return assistantJson({error:"rate_limit"},429);
  const topic=requestTopic(input),control=await getAiControl();
  if(!allowedTopic(control,"customer",topic)){await recordAiUsage("customer",topic,"disabled");return assistantJson({error:"disabled"},403)}
  // Live catalogue and fixed rules only, no paid model or free-text forwarding.
  const answer=input.kind==="recommend"?await customerRecommendation(input,control):{kind:"faq",...await customerAnswer(topic,input.locale,control),mode:"local",advice:null};
  const latest=await getAiControl();
  if(!allowedTopic(latest,"customer",topic)){await recordAiUsage("customer",topic,"disabled");return assistantJson({error:"disabled"},403)}
  if(latest.version!==control.version)return assistantJson({error:"settings_changed"},409);
  await recordAiUsage("customer",topic,"local");
  return assistantJson(answer);
 }catch{return assistantJson({error:"unavailable"},503)}
}
