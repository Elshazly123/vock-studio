import {chatTopics,chatScope,explicitChatTopics,serviceTopics,type ChatInput} from "./chat-policy";
import type {CustomerTopic} from "./ai-assistant-policy";
import {asksForRecommendation,socialIntent,isIdentityIntent,lastUserText,explicitlyOutsideStudio} from "./bulbul-conversation";
import type {RecommendationInput,SalesService,SalesIntent} from "./sales-assistant-policy";
const digits=(s:string)=>s.normalize("NFKC").replace(/[\u0660-\u0669\u06f0-\u06f9]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)<0x6f0?0x660:0x6f0))).replace(/[,،٬](?=\d{3}(?:\D|$))/g,"");
export function chatRecommendationInput(input:ChatInput):RecommendationInput|null{
 if(chatScope("customer",input)!=="business"||!asksForRecommendation(lastUserText(input)))return null;
 const topics=chatTopics("customer",input).filter(t=>serviceTopics.includes(t as CustomerTopic));
 if(topics.length!==1||chatTopics("customer",input).length!==1)return null;
 const service=topics[0] as SalesService;
 // Only use user text within the current service context. Never infer from model replies.
 const qs:string[]=[];
 for(const m of [...input.messages].reverse()){
  if(m.role!=="user")continue;
  const social=socialIntent(m.content);
  if(isIdentityIntent(social)||social==="reset"||social==="defer"||social==="repair")break;
  if(social)continue;
  if(explicitlyOutsideStudio(m.content))break;
  const explicit=explicitChatTopics("customer",m.content);
  if(explicit.includes("catalog")||explicit.some(t=>serviceTopics.includes(t as CustomerTopic)&&t!==service))break;
  qs.unshift(digits(m.content.toLowerCase()));
 }
 let quantity:number|null=null,intent:SalesIntent="session",budget:number|null=null,hasBudget=false;
 for(const [i,q] of qs.entries()){
  const budgetMark=/(?:ميزاني(?:تي|ة)|budget|معايا|معاي|حد أقصى|حد اقصى|up to)\s*(?:هي|is|:|=)?\s*(\d+)(?![\d.])/i;
  if(/ميزاني|budget|معايا|معاي|حد أقصى|حد اقصى|up to/i.test(q)){
   hasBudget=true;const match=q.match(budgetMark);budget=match?Number(match[1]):null;
  }
  const reels=q.match(/(?:^|\D)(\d+)\s*(?:ريلز?|reels?)(?![a-z])/i);
  const hrs=q.match(/(?:^|\D)(\d+)\s*(?:ساع(?:ة|ات|ه)|hours?|hrs?)(?![a-z])/i);
  const hourWord=/ساعتين|ساعتان|two hours/.test(q)?2:/(?:^|\s)ساعة(?:\s|$)|one hour/.test(q)?1:null;
  if(reels&&service==="reels"&&!hrs){quantity=Number(reels[1]);intent="reels_count"}
  else if((hrs||hourWord)&&!(reels&&service==="reels")){quantity=hrs?Number(hrs[1]):hourWord;intent=/باق[ةه]|رصيد|package|bundle/.test(q)&&service!=="photography"?"hours_package":"session"}
  else if(reels&&hrs)return null;
  // A bare positive integer answers the preceding service-quantity question
  // only if a user-established single service has no prior quantity or budget.
  else if(i>0&&quantity===null&&!hasBudget&&/^\s*\d{1,3}\s*$/.test(q)){
   const earlier=qs.slice(0,i).join(" ");
   if(/ميزان|budget|معايا|معاي|بكام|سعر|price|cost|how much/.test(earlier))return null;
   quantity=Number(q.trim());
   intent=service==="reels"?"reels_count":"session";
  }
 }
 if(service==="editing"||!quantity||!Number.isSafeInteger(quantity)||quantity<1||quantity>(intent==="session"?24:999)||hasBudget&&(budget===null||!Number.isSafeInteger(budget)||budget<1||budget>1000000))return null;
 return {kind:"recommend",locale:input.locale,service,intent,quantity,budget};
}

