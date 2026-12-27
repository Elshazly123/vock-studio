import {getCurrentUser} from "./session";
import {managerAllowed,MONTHLY_MODEL_CALLS,type ManagerTopic,type CustomerTopic} from "./ai-assistant-policy";
import {assistantJson,readAssistantInput} from "./ai-assistant-http";
import {getAiControl,recordAiUsage} from "./ai-foundation-store";
import {type Audience} from "./ai-foundation-policy";
import {customerAnswer,customerRecommendation,type Action} from "./ai-assistant-data";
import {buildStudioManagerChatReport} from "./studio-manager-data";
import {limitIp,takePublicLimit} from "./public-limits";
import {reserveModelCall} from "./ai-assistant-gateway";
import {parseChat,privateText,chatTopic,chatTopics,chatAllowed,scopedHistory,chatEnabled,projectChatToken,requestChat,CHAT_INPUT_BYTES,type ChatFact} from "./chat-policy";
import {chatRecommendationInput} from "./bulbul-intent";
export async function handleChat(request:Request,audience:Audience){
 try{
  const owner=audience==="owner";
  const user=owner?await getCurrentUser():null;
  if(owner&&(!user||!managerAllowed(user)))return assistantJson({error:"forbidden"},403);
  let input;try{input=parseChat(await readAssistantInput(request,CHAT_INPUT_BYTES))}catch{return assistantJson({error:"invalid_request"},400)}
  if(!input)return assistantJson({error:"invalid_request"},400);
  if(input.messages.some(m=>privateText(m.content)))return assistantJson({error:"privacy"},400);
  if(owner?!await takePublicLimit("chat-owner",user!.id,12):(!await limitIp("chat-customer",8)||!await takePublicLimit("chat-customer-global","global",60)))return assistantJson({error:"rate_limit"},429);
  const topics=chatTopics(audience,input),topic=chatTopic(audience,input),control=await getAiControl();
  if(!chatAllowed(control,audience,input))return assistantJson({error:"disabled"},403);
  const t=(a:string,b:string)=>input.locale==="ar"?a:b;
  let facts:ChatFact[]=[],actions:Action[]=[],verified:ChatFact[]=[],local:string;
  // Exact catalogue matching and calendar questions must never be paraphrased by the model:
  // catalogue matches do not prove live availability. Return deterministic verified results.
  let deterministic=!owner&&topics.includes("booking");
  // Only English/Arabic public catalogue text or aggregate report metrics. No raw client/booking/payment rows.
  if(owner){
   const report=await buildStudioManagerChatReport(control,topics as ManagerTopic[],input.locale);
   facts=[{label:"Report date (Cairo)",value:report.day},...report.alerts.slice(0,6).map(a=>({label:a.severity+" · "+a.title,value:a.reason+" "+a.action})),...report.sections.flatMap(s=>[{label:s.title,value:s.description},...s.metrics.map(m=>({label:s.title+" · "+m.label,value:m.value}))])];
   if(report.unavailable.length)facts.push({label:"Unavailable modules",value:report.unavailable.join(", ")});
   actions=[...report.alerts.slice(0,3).map(a=>({label:a.action,href:a.href})),...report.sections.map(s=>({label:s.title,href:s.href}))];
   local=report.sections.length?t("أقدر أعرض المؤشرات المسجلة حاليًا:","Here are the current recorded indicators:")+"\n"+facts.filter(f=>f.value.length<60).slice(0,12).map(f=>f.label+": "+f.value).join("\n"):t("المؤشرات المطلوبة غير متاحة حاليًا.","The requested metrics are currently unavailable.");
   if(report.alerts.length)local=report.alerts.slice(0,3).map(a=>a.title+": "+a.reason).join("\n")+"\n"+local;
  }else{
   const rec=chatRecommendationInput(input);
   if(rec){
    deterministic=true;
    const result=await customerRecommendation(rec,control);
    const money=(n:number)=>new Intl.NumberFormat(input.locale==="ar"?"ar-EG":"en-EG",{maximumFractionDigits:2}).format(n)+t(" جنيه"," EGP");
    verified=result.options.map(o=>({label:o.title,value:money(o.price)+(o.deposit!==null?" · "+t("عربون","Deposit")+": "+money(o.deposit)+" · "+t("متبقي","Balance")+": "+money(o.balance!):"")+" · "+o.description}));
    facts=[{label:"Verified recommendation status",value:result.status},{label:"Requested quantity and budget",value:rec.quantity+" · "+rec.intent+" · "+(rec.budget===null?"No budget specified":money(rec.budget))},{label:"Verified recommendation",value:result.summary},...verified];
    actions=[...result.options.map(o=>o.action),{...result.quote,kind:"quote"}];
    local=(result.status==="matched"?t("تمام، لقيت اختيار مناسب لطلبك من الكتالوج الحالي. ","I found a current catalogue match for your request. "):"")+result.summary;
   }else{
    const answers=await Promise.all(topics.map(topic=>customerAnswer(topic as CustomerTopic,input.locale,control)));
    // Alternate across selected topics so a long catalogue can't crowd out the others.
    facts=answers.map((a,i)=>({label:"Studio information · "+topics[i],value:a.summary}));
    const max=Math.max(0,...answers.map(a=>a.facts.length));
    for(let i=0;i<max;i++)for(const a of answers)if(a.facts[i])facts.push(a.facts[i]);
    actions=answers.flatMap(a=>a.actions);
    local=[...new Set(answers.map(a=>a.summary))].join("\n")+(facts.length>answers.length?"\n"+facts.slice(answers.length,answers.length+12).map(f=>f.label+": "+f.value).join("\n"):"");
   }
  }
  actions=[...new Map(actions.map(a=>[a.href,a])).values()].slice(0,6);

  const valid=async()=>{
   if(owner){const active=await getCurrentUser();if(!active||active.id!==user!.id||!managerAllowed(active))return false}
   const latest=await getAiControl();
   return latest.version===control.version&&chatAllowed(latest,audience,input)&&latest.modelMonthlyLimit===control.modelMonthlyLimit;
  };
  if(!await valid())return assistantJson({error:"settings_changed"},409);
  let answer:string|null=null,mode:"local"|"ai"|"unavailable"="local";
  // At most 300 reservations globally/model/month. 10,000 bytes max request + 512 output
  // tokens at the selected model's listed rates leaves headroom under the $2 Gateway cap.
  // No private API key, retries, secondary model, BYOK or paid calls in production.
  const limit=Math.min(control.modelMonthlyLimit,MONTHLY_MODEL_CALLS);
  if(!deterministic&&chatEnabled(process.env)&&Number.isSafeInteger(limit)&&limit>0){
   mode="unavailable";
   const token=projectChatToken(request.headers.get("x-vercel-oidc-token")||process.env.VERCEL_OIDC_TOKEN);
   if(token&&await reserveModelCall(limit)){
    await recordAiUsage(audience,topic,"model_reserved");
    if(!await valid())return assistantJson({error:"settings_changed"},409);
    answer=await requestChat(audience,scopedHistory(control,audience,input),facts,token);
    if(answer)mode="ai";
   }
  }
  if(!await valid())return assistantJson({error:"settings_changed"},409);
  await recordAiUsage(audience,topic,mode);
  return assistantJson({mode,reply:answer??local.slice(0,1600),actions,verified,model:mode==="ai"?"GPT-5 mini":null});
 }catch{return assistantJson({error:"unavailable"},503)}
}
