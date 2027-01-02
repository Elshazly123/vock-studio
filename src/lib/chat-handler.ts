import {salesPlan,conversationPlan} from "./bulbul-mind";
import {qualityEvent,ticket} from "./bulbul-quality";
import {salesDialogue,depositRequest} from "./bulbul-intent";
import {dialogueLanguage} from "./bulbul-conversation";
import {takeChatAllowance,retryAfterWindow} from "./chat-rate-policy";
import {getCurrentUser} from "./session";
import {managerAllowed,MONTHLY_MODEL_CALLS,type ManagerTopic,type CustomerTopic} from "./ai-assistant-policy";
import {assistantJson,readAssistantInput} from "./ai-assistant-http";
import {getAiControl,recordAiUsage} from "./ai-foundation-store";
import {type Audience} from "./ai-foundation-policy";
import {customerAnswer,customerRecommendation,customerCatalogueChoices,type Action} from "./ai-assistant-data";
import {buildStudioManagerChatSnapshot} from "./studio-manager-data";
import {limitIp,takePublicLimit,PUBLIC_WINDOW_MS} from "./public-limits";
import {reserveModelCall} from "./ai-assistant-gateway";
import {responseIssue,parseChat,privateText,chatTopic,chatTopics,serviceTopics,chatScope,recoverMisunderstoodQuestion,chatAllowed,scopedHistory,chatEnabled,projectChatToken,requestChat,CHAT_INPUT_BYTES,type ChatFact} from "./chat-policy";
import {managementIntent,managementReply,wantsGoalData} from "./bulbul-management";
import {lastUserText,catalogueIntent,dependentOfferQuery,repairFollowup} from "./bulbul-conversation";
import {fractionalDuration,budgetFromTurn,turnQuantity,salesRequirements,type SalesRequirements} from "./bulbul-sales-context";
import {budgetAdvice,catalogueDialogue} from "./bulbul-catalogue-dialogue";
import {chatRecommendationInput,chatSalesRequirements,priorCatalogueBudget} from "./bulbul-intent";
import {depositReply,customerConversation,managerConversation,recommendationReply,socialReply,conversationBoundaryReply,dataLimitReply,isInclusionQuestion,isComparisonQuestion} from "./bulbul-personality";
export async function handleChat(request:Request,audience:Audience){
 try{
  const owner=audience==="owner";
  const user=owner?await getCurrentUser():null;
  if(owner&&(!user||!managerAllowed(user)))return assistantJson({error:"forbidden"},403);
  let input;try{input=parseChat(await readAssistantInput(request,CHAT_INPUT_BYTES))}catch{return assistantJson({error:"invalid_request"},400)}
  if(!input)return assistantJson({error:"invalid_request"},400);
  input={...input,locale:dialogueLanguage(input)};
  if(input.messages.some(m=>privateText(m.content)))return assistantJson({error:"privacy"},400);
  if(!owner)input=salesDialogue(input);
  // A correction asks us to re-answer the preceding question, not to ask
  // the customer to repeat the same information. No prior assistant figures
  // are trusted and every recovered question is permission/rate checked.
  const originalPreviousReply=input.messages.at(-2)?.content??"";
  const recovered=recoverMisunderstoodQuestion(audience,input);
  if(recovered)input=recovered;
  const now=new Date(),limits={ip:limitIp,key:takePublicLimit},ownerId=owner?user!.id:null;
  if(!await takeChatAllowance(ownerId,"total",limits,now)){
   const retryAfter=retryAfterWindow(now,PUBLIC_WINDOW_MS);
   const response=assistantJson({error:"rate_limit",retryAfter},429);response.headers.set("Retry-After",String(retryAfter));return response;
  }
  const topics=chatTopics(audience,input),topic=chatTopic(audience,input),control=await getAiControl();
  if(!chatAllowed(control,audience,input))return assistantJson({error:"disabled"},403);
  let facts:ChatFact[]=[],actions:Action[]=[],verified:ChatFact[]=[],local:string;
  // Short, trustworthy, catalogue/ledger-driven replies work without a model.
  // Optional model use is reserved for non-deterministic conversation in the
  // existing gated Preview only. Never use it for prices, availability or actions.
  let deterministic=true;
  const scope=chatScope(audience,input),simple=socialReply(input,owner);
  let displayMode:"conversation"|"limited"|null=null;
  const history=scopedHistory(control,audience,input,true);
  const plan=!owner&&!topics.some(t=>t==="booking"||t==="policy"||t==="contact")&&chatEnabled(process.env)&&control.modelMonthlyLimit>0&&
   !catalogueIntent(lastUserText(input))&&!depositRequest(input)&&!chatRecommendationInput(input)
   ?conversationPlan(history,scope):null;
  if(plan){
   // Start with the model. No live catalogue/ledger reads or executable actions.
   // The local reply is constructed only if the gateway cannot answer.
   deterministic=false;
   local="";
  }else if(simple){
   ({reply:local,actions,verified,deterministic}=simple);displayMode="conversation";
  }else if(scope!=="business"){
   ({reply:local,actions,verified,deterministic}=conversationBoundaryReply(input,owner,scope==="outside"?"outside":"neutral"));displayMode="conversation";
  }else if(!await takeChatAllowance(ownerId,"data",limits,now)){
   ({reply:local,actions,verified,deterministic}=dataLimitReply(input,owner));displayMode="limited";
  }else if(owner){
   const snapshot=await buildStudioManagerChatSnapshot(control,topics as ManagerTopic[],input.locale,wantsGoalData(managementIntent(lastUserText(input))));
   const {report}=snapshot;
   facts=[{label:"Report date (Cairo)",value:report.day},...report.alerts.slice(0,6).map(a=>({label:a.severity+" · "+a.title,value:a.reason+" "+a.action})),...report.sections.flatMap(s=>[{label:s.title,value:s.description},...s.metrics.map(m=>({label:s.title+" · "+m.label,value:m.value}))])];
   if(report.unavailable.length)facts.push({label:"Unavailable modules",value:report.unavailable.join(", ")});
   const decision=managementReply(input,snapshot);
   ({reply:local,actions,verified,deterministic}=decision??managerConversation(input,report));
   if(decision&&report.sections.length&&!report.unavailable.length&&
      ["plan","priority","growth"].includes(managementIntent(lastUserText(input)))&&chatEnabled(process.env)){
    // First give the adviser the server-computed recommendation and its figures.
    // Keep the same permission-checked links and preserve the report on failure.
    facts.unshift({label:"Calculated operational brief",value:decision.reply.slice(0,500)});
    deterministic=false;
   }
  }else{
   const latest=lastUserText(input);
   const deposit=depositRequest(input);
   const paid=/دفعت|حولت العربون|paid the deposit/i.test(latest)&&/حجز|عربون|booking|deposit/i.test(latest);
   const catalogue=topics.includes("policy")?null:catalogueIntent(latest);
   const catalogTopics=topics.filter(t=>t==="catalog"||serviceTopics.includes(t as CustomerTopic));
   const rec=chatRecommendationInput(input);
   if(paid&&!/استرداد|ألغي|الغي|إلغاء|الغاء|refund|cancel/i.test(latest)){
    local=input.locale==="ar"?"مش قادر أتحقق من الدفع هنا. تابع حجزك من الرابط، والتأكيد بعد مراجعة الفريق.":"I can’t verify payment here. Check your booking for confirmation after team review.";
    if(control.customerTopics.includes("booking"))actions=[{label:input.locale==="ar"?"متابعة الحجز":"Check booking",href:"/book/access"}];
   }else if(fractionalDuration(latest)&&(catalogTopics.length||deposit||rec||topics.includes("booking"))&&!topics.includes("policy")&&!/مدة الفيديو|مدة الحلقة|طول الفيديو|video length|episode length/i.test(latest)){
    deterministic=true;
    local=input.locale==="ar"?"المدة دي محتاجة تسعير من الفريق. اطلب عرض سعر بالمدة كاملة عشان الحساب يبقى دقيق.":"Ask the team for a custom quote covering the full duration.";
    if(catalogTopics.length)actions=[{label:input.locale==="ar"?"اطلب عرض سعر":"Request a quote",href:(input.locale==="ar"?"/ar":"")+"/pricing#custom",kind:"quote"}];
   }else if(deposit){
    const result=await customerRecommendation(deposit,control);
    ({reply:local,actions}=depositReply(input,result,deposit.quantity));
   }else if(catalogue&&catalogTopics.length){
    const choices=(await Promise.all(catalogTopics.map(t=>customerCatalogueChoices(t as CustomerTopic,input.locale,control)))).flat();
    const selection=catalogTopics.length===1?catalogTopics[0] as CustomerTopic:"catalog";
    const latestText=lastUserText(input);
    const service=selection==="catalog"?null:selection as import("./sales-assistant-policy").SalesService;
    const directBudget=budgetFromTurn(latestText);
    let requirements:SalesRequirements|undefined=service&&(catalogue==="alternatives"||dependentOfferQuery(latestText)||turnQuantity(latestText,service))?chatSalesRequirements(input,service):service?salesRequirements([latestText],service):undefined;
    // A broad query with an explicit cap still respects it, without inferring
    // a particular service or duration from an unrelated previous subject.
    if(!requirements&&directBudget.specified)requirements={quantity:null,intent:"session",budget:directBudget.amount,budgetSpecified:true,ambiguous:false,multiSession:false};
    const previous=input.messages.at(-2)?.content??"";
    const unseen=catalogue==="alternatives"&&!requirements?.quantity?choices.filter(c=>!previous.includes("• "+c.title+":")):choices;
    if(!unseen.length&&choices.length){
     local=input.locale==="ar"?"دي كل الاختيارات اللي لقيتها. تحب نقلل المدة ولا نراجع عرض مخصص؟":"No further options found. Shorter session or a custom quote?";
    }else ({reply:local,actions,verified,deterministic}=catalogueDialogue(input.locale,catalogue,selection,latestText==="cheaper option smaller"&&requirements?.quantity?unseen.filter(c=>c.quantity<requirements!.quantity!):unseen,requirements,catalogue==="offers"&&selection==="catalog"&&!directBudget.specified?priorCatalogueBudget(input):null));
   }else if(rec&&!isInclusionQuestion(input)&&!isComparisonQuestion(input)){
    const result=await customerRecommendation(rec,control);
    ({reply:local,actions,verified,deterministic}=recommendationReply(input,result,rec.quantity,rec.budget));
    if(lastUserText(input)==="price unchanged scope"){
     local=input.locale==="ar"?"هنحافظ على نفس طلبك. تقدر تطلب تسعير مخصص من الفريق، وأي تخفيض محتاج موافقتهم.":"Keep the same scope and request a custom quote. Any discount needs team approval.";
     actions=[{...result.quote,kind:"quote"}];verified=[];deterministic=true;
    }else if(result.status==="over_budget"&&rec.budget!==null){
     const advice=budgetAdvice(input.locale,rec,await customerCatalogueChoices(rec.service,input.locale,control));
     if(advice){local=advice;deterministic=true;verified=[]}
    }
   }else{
    const answers=await Promise.all(topics.map(topic=>customerAnswer(topic as CustomerTopic,input.locale,control)));
    // Alternate across selected topics so a long catalogue cannot crowd out another.
    facts=answers.map((a,i)=>({label:"Studio information · "+topics[i],value:a.summary}));
    const max=Math.max(0,...answers.map(a=>a.facts.length));
    for(let i=0;i<max;i++)for(const a of answers)if(a.facts[i])facts.push(a.facts[i]);
    const services=topics.filter(topic=>serviceTopics.includes(topic as CustomerTopic));
    const requirements=services.length===1?chatSalesRequirements(input,services[0] as import("./sales-assistant-policy").SalesService):undefined;
    if(requirements?.budget!=null&&!requirements.quantity&&/^budget [0-9]+$/.test(latest)){
     const service=services[0] as import("./sales-assistant-policy").SalesService;
     ({reply:local,actions}=catalogueDialogue(input.locale,"alternatives",service,await customerCatalogueChoices(service,input.locale,control),requirements));
    }else {
     ({reply:local,actions,verified,deterministic}=customerConversation(input,topics as CustomerTopic[],answers,requirements));
     // Model leads open consultations. Keep commercial answers and actions authoritative.
     if(deterministic&&!actions.length&&!verified.length&&!rec&&!deposit&&!catalogue&&
        !requirements?.quantity&&!requirements?.budgetSpecified&&services.length===1&&topics.length===1&&
        salesPlan(scopedHistory(control,audience,input)).advice)deterministic=false;
    }
   }
  }
  actions=[...new Map(actions.map(a=>[a.href,a])).values()].slice(0,6);

  const valid=async()=>{
   if(owner){const active=await getCurrentUser();if(!active||active.id!==user!.id||!managerAllowed(active))return false}
   const latest=await getAiControl();
   return latest.version===control.version&&chatAllowed(latest,audience,input)&&latest.modelMonthlyLimit===control.modelMonthlyLimit;
  };
  if(!await valid())return assistantJson({error:"settings_changed"},409);
  let failure="";
  let answer:string|null=null,mode:"local"|"ai"|"unavailable"="local";
  // Monthly reservations and the request size ceiling are unchanged. Analysis may
  // use 1024 completion tokens instead of 512 to leave room for final text. At the
  // documented GPT-5 mini rates this remains below the existing $2 Gateway cap.
  // No private API key, retries, secondary model, BYOK or paid calls in production.
  const limit=Math.min(control.modelMonthlyLimit,MONTHLY_MODEL_CALLS);
  if(!deterministic&&chatEnabled(process.env)&&Number.isSafeInteger(limit)&&limit>0){
   mode="unavailable";
   const token=projectChatToken(request.headers.get("x-vercel-oidc-token")||process.env.VERCEL_OIDC_TOKEN);
   if(token&&await reserveModelCall(limit)){
    await recordAiUsage(audience,topic,"model_reserved");
    if(!await valid())return assistantJson({error:"settings_changed"},409);
    answer=await requestChat(audience,plan?history:scopedHistory(control,audience,input),facts,token,fetch,reason=>{failure=reason;console.warn("[bulbul] model fallback:",reason)},!!plan);
    if(answer)mode="ai";
   }else console.warn("[bulbul] model fallback:",token?"quota_unavailable":"project_token_unavailable");
  }
  if(!await valid())return assistantJson({error:"settings_changed"},409);
  await recordAiUsage(audience,topic,mode);
  if(plan&&!answer){
   const fallback=simple??customerConversation(history,topics as CustomerTopic[],[]);
   local=plan.uncertainty===1&&input.locale==="ar"?"نبدأ من شغلك ونطلع منه فكرة بسيطة. بتقدّم منتج ولا خدمة؟":fallback.actions.length||/الكتالوج|توضح قصدك|catalogue|clarify/i.test(fallback.reply)
    ?(input.locale==="ar"?"جرّب تبدأ بلقطة للنتيجة، وبعدها ورّي خطوة من شغلك توضح للعميل إزاي وصلت لها.":"Start with the result, then show one step that explains how you got there.")
    :fallback.reply;
  }
  const weak=!plan&&!answer&&scope==="business"&&!deterministic?responseIssue(local,input):null;
  const resolved=weak?(owner?(input.locale==="ar"?"تحب أراجع سبب التغيّر ولا أحدد أول خطوة للفريق؟":"Should I examine the change or identify the first team action?"):(input.locale==="ar"?"محتاج مقارنة في السعر، ولا ترشيح يناسب هدف التصوير؟":"Would a price comparison or a recommendation for your shoot help?")):answer??local;
  const followup=recovered?repairFollowup(input,owner,originalPreviousReply,resolved):null;
  const finalReply=followup??((recovered?(input.locale==="ar"?"حقك عليّ. ":"Sorry, I misunderstood. "):"")+resolved);
  const signal=failure||weak||(followup?"duplicate":recovered?"repair":mode==="unavailable"?"gateway":displayMode==="limited"?"limited":"");
  const category=["duplicate","repair","unverified_action","generic_clarification","grounding_or_length","completion_limit","limited"].includes(signal)?signal:signal?"gateway":"";
  const label=scope==="business"?topic:owner?"overview":"catalog";
  await Promise.all(["reply",...(category?[category]:[])].map(k=>qualityEvent(audience,label,k))).catch(()=>console.warn("[bulbul] quality counters unavailable"));
  return assistantJson({feedback:ticket(audience,label),mode:followup?"conversation":displayMode??mode,reply:finalReply.slice(0,1600),actions:followup?[]:actions,verified:followup?[]:verified,model:mode==="ai"?"GPT-5 mini":null});
 }catch{return assistantJson({error:"unavailable"},503)}
}

