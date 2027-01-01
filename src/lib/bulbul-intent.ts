import {saleText} from "./bulbul-sales-context";
import {chatTopics,chatScope,explicitChatTopics,serviceTopics,type ChatInput} from "./chat-policy";
import type {CustomerTopic} from "./ai-assistant-policy";
import {asksForRecommendation,socialIntent,isIdentityIntent,lastUserText,explicitlyOutsideStudio,followsPriorScope,asksForAnalysis,hasCustomerBusinessSignal,isMisunderstanding,catalogueIntent} from "./bulbul-conversation";
import type {RecommendationInput,SalesService} from "./sales-assistant-policy";
import {salesRequirements,turnQuantity,isAvailabilityQuestion,isClosingRequest,budgetFromTurn} from "./bulbul-sales-context";
export function chatSalesRequirements(input:ChatInput,service:SalesService){
 const qs:string[]=[];
 for(const m of [...input.messages].reverse()){
  if(m.role!=="user")continue;
  const social=socialIntent(m.content);
  if(social==="repair"&&isMisunderstanding(m.content))continue;
  if(isIdentityIntent(social)||social==="reset"||social==="defer"||social==="repair")break;
  if(social)continue;
  if(explicitlyOutsideStudio(m.content))break;
  const explicit=explicitChatTopics("customer",m.content);
  if(explicit.includes("catalog")||explicit.some(t=>serviceTopics.includes(t as CustomerTopic)&&t!==service))break;
  if(qs.length&&!explicit.length&&!followsPriorScope(m.content)&&!hasCustomerBusinessSignal(m.content)&&!turnQuantity(m.content,service))break;
  qs.unshift(m.content);
 }
 return salesRequirements(qs,service);
}
export function chatRecommendationInput(input:ChatInput):RecommendationInput|null{
 const latest=lastUserText(input);
 if(chatScope("customer",input)!=="business"||catalogueIntent(latest))return null;
 const all=chatTopics("customer",input),topics=all.filter(t=>serviceTopics.includes(t as CustomerTopic));
 if(topics.length!==1||all.some(t=>!serviceTopics.includes(t as CustomerTopic)&&t!=="booking")||all.includes("booking")&&(!isClosingRequest(latest)||isAvailabilityQuestion(latest)))return null;
 const service=topics[0] as SalesService;
 if(!asksForRecommendation(latest)&&(!turnQuantity(latest,service)||asksForAnalysis(latest)))return null;
 const {quantity,intent,budget,budgetSpecified,ambiguous,multiSession}=chatSalesRequirements(input,service);
 if(service==="editing"||ambiguous||multiSession&&intent!=="hours_package"||!quantity||!Number.isSafeInteger(quantity)||quantity<1||quantity>(intent==="session"?24:999)||budgetSpecified&&budget===null)return null;
 return {kind:"recommend",locale:input.locale,service,intent,quantity,budget};
}

// Broad catalogue discovery may be a new comparison, so a prior budget is
// a ranking hint, not a hard constraint. Never get it from assistant text.
export function priorCatalogueBudget(input:ChatInput){
 if(/بغض النظر عن السعر|مش مهم السعر|regardless of price|any budget/i.test(lastUserText(input)))return null;
 for(const m of [...input.messages].reverse()){
  if(m.role!=="user")continue;
  const social=socialIntent(m.content);
  if(isIdentityIntent(social)||social==="reset"||social==="defer"||explicitlyOutsideStudio(m.content)||social==="repair"&&!isMisunderstanding(m.content))break;
  if(social)continue;
  const cap=budgetFromTurn(m.content);
  if(cap.clear)return null;
  if(cap.specified)return cap.amount;
  if(!hasCustomerBusinessSignal(m.content)&&!followsPriorScope(m.content))break;
 }
 return null;
}

// Resolve short edits only from the user's earlier requirements. Rebuild the
// bounded window each turn, so a later closing request retains each correction.
export function salesDialogue(input:ChatInput):ChatInput{
 const messages:ChatInput["messages"]=[];
 for(const m of input.messages){
  if(m.role!=="user"||messages.length<2){messages.push(m);continue}
  const previous={...input,messages:messages.slice(0,-1)};
  const topics=chatTopics("customer",previous).filter(t=>serviceTopics.includes(t as CustomerTopic));
  if(topics.length!==1||chatScope("customer",previous)!=="business"){messages.push(m);continue}
  const service=topics[0] as SalesService;
  const req=chatSalesRequirements(previous,service);
  const q=saleText(m.content);
  const cap=q.match(/^(?:طب |طيب |لا )?(?:اخري|حدي|اقصي حاج[هة]|السقف|سقف الميزاني[هة]|ب?حد اقصي|مش هقدر (?:ادفع|ازود) (?:اكتر من|عن)|my (?:limit|budget) is|i can do|i can spend|i can only spend|at most|no more than) (\d+)(?: جنيه| egp| ج)?(?: بس| only)?$/)
   ??q.match(/^(\d+)(?: جنيه| egp| ج)(?: بس| only)?$/);
  const edit=q.match(/^(?:طب |طيب |لا )?(?:خليهم|خليها|قصدي|اقصد|make it|i meant) (\d{1,3})(?: بس| only)?$/);
  let content=m.content;
  if(req.quantity&&!req.ambiguous&&/^(?:طب |طيب |اه |ايوه )?(?:نقلل|نقلله|نقلل العدد|نقلل المده|نقلل المدة|ينفع نقلل|reduce it|reduce the count|reduce the duration)$/.test(q))content="cheaper option smaller";
  else if(req.quantity&&!req.ambiguous&&/^(?:لا |خلي |نحافظ علي )?(?:نفس العدد|نفس المده|نفس المدة|نفس الطلب|keep the count|keep the duration|same count|same duration)$/.test(q))content="price unchanged scope";
  else if(cap&&!/[?؟]/.test(m.content)&&Number(cap[1])>0)content="budget "+cap[1];
  else if(edit&&req.quantity&&!req.ambiguous&&Number(edit[1])>0){
   const unit=req.intent==="reels_count"?" reels":req.intent==="hours_package"?" hours package":" hours";
   content=edit[1]+unit;
  }else if(/^(?:طب |طيب )?(?:السعر عالي|كده غالي|غالي اوي|غالي عليا|ده كتير|ده غالي|that.s too expensive|over my budget)$/.test(q))content="too expensive";
  else if(/^(?:تمام |خلاص |طيب )?(?:يلا نحجز|احجزها|احجزه|احجزلي كده|موافق احجز|عايز اكمل الحجز|let.s book it|go ahead and book it)$/.test(q))content="book it";
  messages.push({...m,content});
 }
 return {...input,messages};
}

export function depositRequest(input:ChatInput):RecommendationInput|null{
 const text=saleText(lastUserText(input)),topics=chatTopics("customer",input);
 const services=topics.filter(t=>serviceTopics.includes(t as CustomerTopic));
 if(/[0-9]\.[0-9]|ونص|وربع|ولا|\bor\b|الا ربع|بين /.test(text)||!topics.includes("policy")||services.length!==1||!/(عربون|deposit)/.test(text)||/دفعت|مدفوع|حجزي|الغي|الغاء|استرداد|تاجيل|استرجاع|paid|cancel|refund|existing|خصم|كوبون|coupon|discount|نص|نصف|دقيق|ربع|half|minute/.test(text))return null;
 const service=services[0] as SalesService;
 const req=chatSalesRequirements(input,service);
 if(req.ambiguous||req.multiSession||req.intent!=="session"||service==="editing"||!req.quantity||req.quantity>24)return null;
 return {kind:"recommend",locale:input.locale,service,intent:"session",quantity:req.quantity,budget:null};
}
