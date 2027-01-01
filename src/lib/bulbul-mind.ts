import type {ChatInput} from "./chat-policy";
import {normalizeTurn,socialIntent,explicitlyOutsideStudio} from "./bulbul-conversation";

// Recompute from bounded user history. No stored profiles or assistant guesses.
export function salesPlan(input:ChatInput){
 let goal="",concern="",service="",latest="";
 for(const message of input.messages){
  if(message.role!=="user")continue;
  const q=normalizeTurn(message.content);
  latest=q;
  const social=socialIntent(q);
  if(social==="reset"||social==="defer"||explicitlyOutsideStudio(q)||/موضوع (?:تاني|جديد)|new topic/.test(q)){
   goal=concern=service="";
   continue;
  }
  if(social)continue;
  const next=/بودكاست|podcast/.test(q)?"podcast":/ريلز?|reels?/.test(q)?"reels":/لوكيشن|location/.test(q)?"location":"";
  if(next&&service&&next!==service){goal=concern=""}
  if(next)service=next;
  const positive=q.replace(/(?:مش عايز|مش عاوز|بلاش|مش|not) (?:مبيعات|طلبات|انتشار|مشاهدات|sales|reach)/g,"");
  if(positive!==q)goal="";
  if(/انتشار|مشاهدات|وعي|reach|awareness/.test(positive))goal="reach";
  else if(/طلبات|مبيعات|ابيع|لبيع|يطلب|sales|orders/.test(positive))goal="orders";
  else if(/ثقة|ثقه|trust/.test(positive))goal="trust";
  if(/مش (?:غالي|قلقان|خايف)|حليت|خلاص اقتنعت|no longer worried/.test(q))concern="";
  else if(/خايف|قلقان|متردد|محدش يطلب|worried|risk/.test(q))concern="risk";
  else if(/غالي|ارخص|ميزانيتي قليل|expensive|too much/.test(q))concern="cost";
  else if(/مكان تاني|منافس|استوديو تاني|competitor/.test(q))concern="comparison";
 }
 const transaction=/بكام|اسعار|سعر|تكلف|عربون|حجز|احجز|متاح|معاد|ميعاد|دفع|دفعت|باق[هة]|الغاء|استرداد|خصم|شامل|price|book|available|deposit|pay|refund|package/.test(latest);
 const advice=!transaction&&!socialIntent(latest)&&!explicitlyOutsideStudio(latest)&&
  /اقترح|فكر[هة] |انصحني|تنصحني|ابدا|اقنعني|اتصرف|اعمل ايه|اختار ازاي|ازاي اختار|ازاي ازود|خايف|قلقان|متردد|recommend|how (?:can|do|should)|worried/.test(latest);
 const stage=transaction?"transaction":concern?"objection":goal?"strategy":"discovery";
 const move=concern==="risk"?"Offer a small trial and a measurable outcome without guarantees.":concern==="cost"?"Reduce scope and explain the trade-off.":concern==="comparison"?"Compare equivalent deliverables without disparaging rivals.":goal==="orders"?"Link one concrete idea to a trackable buyer action.":goal==="reach"?"Optimize the opening for attention, no hard sell.":goal==="trust"?"Show verifiable evidence.":"Give useful advice before asking one missing detail.";
 return {goal,concern,service,stage,advice,brief:transaction?"":' Stage '+stage+', goal '+(goal||"unknown")+', concern '+(concern||"none")+'. '+move+' Latest request wins. '};
}
