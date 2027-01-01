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
