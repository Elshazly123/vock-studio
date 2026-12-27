import {getCurrentUser} from "./session";
import {managerAllowed,MONTHLY_MODEL_CALLS,type ManagerTopic,type CustomerTopic} from "./ai-assistant-policy";
import {assistantJson,readAssistantInput} from "./ai-assistant-http";
import {getAiControl,recordAiUsage} from "./ai-foundation-store";
import {allowedTopic,type Audience} from "./ai-foundation-policy";
import {customerAnswer,type Action} from "./ai-assistant-data";
import {buildStudioManagerReport} from "./studio-manager-data";
import {limitIp,takePublicLimit} from "./public-limits";
import {reserveModelCall} from "./ai-assistant-gateway";
import {parseChat,privateText,chatTopic,chatEnabled,projectChatToken,requestChat,CHAT_INPUT_BYTES,type ChatFact} from "./chat-policy";
export async function handleChat(request:Request,audience:Audience){
 try{
  const owner=audience==="owner";
  const user=owner?await getCurrentUser():null;
  if(owner&&(!user||!managerAllowed(user)))return assistantJson({error:"forbidden"},403);
  let input;try{input=parseChat(await readAssistantInput(request,CHAT_INPUT_BYTES))}catch{return assistantJson({error:"invalid_request"},400)}
  if(!input)return assistantJson({error:"invalid_request"},400);
  if(input.messages.some(m=>privateText(m.content)))return assistantJson({error:"privacy"},400);
  if(owner?!await takePublicLimit("chat-owner",user!.id,12):(!await limitIp("chat-customer",8)||!await takePublicLimit("chat-customer-global","global",60)))return assistantJson({error:"rate_limit"},429);
  const topic=chatTopic(audience,input),control=await getAiControl();
  if(!allowedTopic(control,audience,topic))return assistantJson({error:"disabled"},403);
  const t=(a:string,b:string)=>input.locale==="ar"?a:b;
  let facts:ChatFact[]=[],actions:Action[]=[],local:string;
  // Only English/Arabic public catalogue text or aggregate report metrics. No raw client/booking/payment rows.
  if(owner){
   const report=await buildStudioManagerReport(control,topic as ManagerTopic,input.locale);
   facts=report.sections.flatMap(s=>[{label:s.title,value:s.description},...s.metrics.map(m=>({label:s.title+" · "+m.label,value:m.value}))]);
   if(report.unavailable.length)facts.push({label:"Unavailable modules",value:report.unavailable.join(", ")});
   actions=report.sections.map(s=>({label:s.title,href:s.href}));
   local=report.sections.length?t("أقدر أعرض المؤشرات المسجلة حاليًا:","Here are the current recorded indicators:")+"\n"+facts.filter(f=>f.value.length<60).slice(0,8).map(f=>f.label+": "+f.value).join("\n"):t("المؤشرات المطلوبة غير متاحة حاليًا.","The requested metrics are currently unavailable.");
   actions=actions.slice(0,4);
  }else{
   const answer=await customerAnswer(topic as CustomerTopic,input.locale,control);
   facts=[{label:"Studio information",value:answer.summary},...answer.facts];
   actions=answer.actions;
   local=answer.summary+(answer.facts.length?"\n"+answer.facts.slice(0,7).map(f=>f.label+": "+f.value).join("\n"):"");
  }
  const valid=async()=>{
   if(owner){const active=await getCurrentUser();if(!active||active.id!==user!.id||!managerAllowed(active))return false}
   const latest=await getAiControl();
   return latest.version===control.version&&allowedTopic(latest,audience,topic)&&latest.modelMonthlyLimit===control.modelMonthlyLimit;
  };
  if(!await valid())return assistantJson({error:"settings_changed"},409);
  let answer:string|null=null,mode:"local"|"ai"|"unavailable"="local";
  // At most 300 reservations globally/model/month. 10,000 bytes max request + 512 output
  // tokens at the selected model's listed rates leaves headroom under the $2 Gateway cap.
  // No private API key, retries, secondary model, BYOK or paid calls in production.
  const limit=Math.min(control.modelMonthlyLimit,MONTHLY_MODEL_CALLS);
  if(chatEnabled(process.env)&&Number.isSafeInteger(limit)&&limit>0){
   mode="unavailable";
   const token=projectChatToken(request.headers.get("x-vercel-oidc-token")||process.env.VERCEL_OIDC_TOKEN);
   if(token&&await reserveModelCall(limit)){
    await recordAiUsage(audience,topic,"model_reserved");
    if(!await valid())return assistantJson({error:"settings_changed"},409);
    answer=await requestChat(audience,input,facts,token);
    if(answer)mode="ai";
   }
  }
  if(!await valid())return assistantJson({error:"settings_changed"},409);
  await recordAiUsage(audience,topic,mode);
  return assistantJson({mode,reply:answer??local.slice(0,1600),actions,model:mode==="ai"?"GPT-5 mini":null});
 }catch{return assistantJson({error:"unavailable"},503)}
}
