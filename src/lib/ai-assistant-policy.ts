import {catalogueIntent} from "./bulbul-conversation";
// Pure policy: client input is never passed to the model. No tools or mutation commands.
export type Language="ar"|"en";
export type CustomerTopic="catalog"|"podcast"|"reels"|"location"|"photography"|"editing"|"booking"|"contact"|"policy";
export type ManagerTopic="overview"|"bookings"|"finance"|"quotations"|"editing"|"marketing"|"health";
export const customerTopics:CustomerTopic[]=["catalog","podcast","reels","location","photography","editing","booking","contact","policy"];
export const managerTopics:ManagerTopic[]=["overview","bookings","finance","quotations","editing","marketing","health"];
export const AI_MODEL="openai/gpt-5-mini";
export const MAX_INPUT_BYTES=2048;
export const MAX_QUESTION=280;
export const MONTHLY_MODEL_CALLS=300;
export function customerTopic(q:string):CustomerTopic {
 const s=q.toLowerCase().normalize("NFKC");
 if(/الغاء|إلغاء|عربون|deposit|cancel|refund|استرجاع|سياس/.test(s))return "policy";
 if(/عنوان|فين|address|contact|location map|واتساب|whatsapp|تواصل/.test(s))return "contact";
 if(!catalogueIntent(q)&&/موعد|متاح|امتى|availability|available|book|حجز|احجز/.test(s))return "booking";
 if(/مونتاج|editing|edit|تعديل الفيديو/.test(s))return "editing";
 if(/بودكاست|podcast/.test(s))return "podcast";
 if(/ريل|reels?|shorts/.test(s))return "reels";
 if(/لوكيشن|location|rental|إيجار|ايجار/.test(s))return "location";
 if(/فوتو|صور|photo|portrait/.test(s))return "photography";
 return "catalog";
}
export function managerAllowed(user:{isOwner:boolean}|null|undefined){return user?.isOwner===true}
// Chat and controls remain owner-only; only read-only reports may be delegated.
export type ReportActor={isOwner:boolean;canTeam:boolean;canBookings:boolean;canQuotations:boolean};
export function managerReportAllowed(user:ReportActor|null|undefined){return !!user&&(user.isOwner||(user.canTeam&&user.canBookings))}
export function managerReportTopics(user:ReportActor|null|undefined):ManagerTopic[]{
 if(!user||!managerReportAllowed(user))return [];
 if(user.isOwner)return [...managerTopics];
 return ["overview","bookings","editing",...(user.canQuotations?["quotations" as const]:[])]
}
export function sameOrigin(origin:string|null,host:string|null,protocol:string){try{if(!origin||!host)return false;const u=new URL(origin);return u.origin===origin&&u.host===host&&u.protocol===protocol&&["https:","http:"].includes(protocol)}catch{return false}}
export function parseAssistantInput(value:unknown,mode:"customer"|"manager"){
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const v=value as Record<string,unknown>;
 if(Object.keys(v).some(k=>!["locale","question","topic"].includes(k)))return null;
 if(v.locale!=="ar"&&v.locale!=="en")return null;
 const locale:Language=v.locale;
 if(mode==="manager"){
  if(v.question!==undefined||typeof v.topic!=="string"||!managerTopics.includes(v.topic as ManagerTopic))return null;
  return {locale,topic:v.topic as ManagerTopic};
 }
 if(typeof v.question!=="string"||v.question.trim().length<1||v.question.length>MAX_QUESTION||v.topic!==undefined)return null;
 return {locale,topic:customerTopic(v.question)};
}
export function monthlyBucket(now:Date){return now.getUTCFullYear()*12+now.getUTCMonth()}
export function monthlyExpiry(now:Date){return new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1))}
export function gatewayEnabled(env:Record<string,string|undefined>){return env.VOCK_AI_MODEL_ENABLED==="1"&&!!(env.VERCEL_OIDC_TOKEN||env.VERCEL==="1")}

