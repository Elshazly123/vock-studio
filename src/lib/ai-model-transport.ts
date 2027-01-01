import {AI_MODEL,customerTopics,managerTopics,type Language,type CustomerTopic,type ManagerTopic} from "./ai-assistant-policy";
export type Mode="local"|"ai"|"unavailable";
export type Advice={mode:Mode;advice:string|null};
export type ModelInput={audience:"owner"|"customer";topic:CustomerTopic|ManagerTopic;locale:Language;facts:Record<string,number>};
const scopedFacts:Record<ManagerTopic,string[]>={
 overview:["todayCount","review","deposit","monthBookings","monthBooked","monthHours","monthRecorded","leads","edits","quoteOpen","quoteAccepted","incidents","visits","opened","converted"],
 bookings:["todayCount","review","deposit"],finance:["monthBookings","monthBooked","monthHours","monthRecorded"],quotations:["quoteOpen","quoteAccepted"],editing:["leads","edits"],marketing:["visits","opened","converted"],health:["incidents"]
};
export function modelPayload(input:ModelInput){
 const owner=input.audience==="owner";
 if(input.locale!=="ar"&&input.locale!=="en")throw Error("locale");
 if(owner&&!managerTopics.includes(input.topic as ManagerTopic)||!owner&&!customerTopics.includes(input.topic as CustomerTopic))throw Error("topic");
 const facts:Record<string,number>={};
 if(owner)for(const key of scopedFacts[input.topic as ManagerTopic]){const v=input.facts[key];if(typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=1e12)facts[key]=v}
 const system=owner?"You are VOCK Studio's read-only operations adviser. Give at most 3 concise recommendations grounded in numerical aggregates. Distinguish observations from suggestions. Never invent numbers, modify anything, send messages or claim any action happened. No names or links.":"You are VOCK Studio's customer guidance adviser. Give one short helpful recommendation based only on the topic. Do not state prices, currency, availability, discounts, contact details or payment instructions. Never claim a booking or send messages. The website separately displays verified facts.";
 return {model:AI_MODEL,messages:[{role:"system",content:system+" Reply in "+(input.locale==="ar"?"Egyptian Arabic.":"English.")},{role:"user",content:JSON.stringify({topic:input.topic,facts})}],max_completion_tokens:450,reasoning_effort:"minimal",stream:false}
}
export async function requestModel(input:ModelInput,key:string,transport:typeof fetch=fetch):Promise<Advice>{
 const unavailable:Advice={mode:"unavailable",advice:null};
 try{
  const reply=await transport("https://ai-gateway.vercel.sh/v1/chat/completions",{method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000),headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(modelPayload(input))});
  if(!reply.ok)return unavailable;
  const data=await reply.json(),text=data?.choices?.[0]?.message?.content;
  // Reject tool calls, missing/truncated results and oversized content. Client renders text only.
  if(data?.choices?.[0]?.message?.tool_calls?.length||data?.choices?.[0]?.finish_reason!=="stop"||typeof text!=="string"||!text.trim()||text.length>1800)return unavailable;
  return {mode:"ai",advice:text.trim()}
 }catch{return unavailable}
}
