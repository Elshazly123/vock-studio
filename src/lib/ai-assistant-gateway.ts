import {prisma} from "./prisma";
import {rateKey,takePublicLimit} from "./public-limits";
import {AI_MODEL,gatewayEnabled,MONTHLY_MODEL_CALLS,monthlyBucket,monthlyExpiry,type Language,type CustomerTopic,type ManagerTopic} from "./ai-assistant-policy";
export type Mode="local"|"ai"|"unavailable";
export type ModelAdvice={mode:Mode;advice:string|null};
// Global monthly reservation (atomic, before any provider request). Existing
// rate-limit table; no customer identifiers, prompts or raw text are stored.
async function reserveModelCall(now=new Date()){
 if(!await takePublicLimit("ai-model-burst","global",8,now))return false;
 const id=rateKey("ai-model-month","global",monthlyBucket(now));
 const rows=await prisma.$queryRaw<{id:string}[]>`
 INSERT INTO public."PublicRateLimit" (id,hits,"expiresAt") VALUES (${id},1,${monthlyExpiry(now)})
 ON CONFLICT (id) DO UPDATE SET hits="PublicRateLimit".hits+1
 WHERE "PublicRateLimit".hits<${MONTHLY_MODEL_CALLS} RETURNING id`;
 return rows.length===1;
}
// No user free-text, customer identity, cookies, URLs, credentials, model tools,
// database rows, actions or account details in this interface.
export async function getModelAdvice(input:{audience:"owner"|"customer";topic:CustomerTopic|ManagerTopic;locale:Language;facts:Record<string,number>},oidc:string|null):Promise<ModelAdvice>{
 if(!gatewayEnabled(process.env))return {mode:"local",advice:null};
 const key=process.env.AI_GATEWAY_API_KEY||process.env.VERCEL_OIDC_TOKEN||(process.env.VERCEL==="1"?oidc:null);
 if(!key)return {mode:"unavailable",advice:null};
 try{
  if(!await reserveModelCall())return {mode:"unavailable",advice:null};
  const system=input.audience==="owner"
   ?"You are VOCK Studio's read-only operations adviser. Give at most 3 concise actionable recommendations grounded in the numerical aggregates. Distinguish observations from suggestions. Never invent numbers, send messages, modify or confirm anything. Do not include names or links."
   :"You are VOCK Studio's customer guidance adviser. Give one short helpful service recommendation based only on the topic. Do not state prices, currency, availability, discounts, contact details or payment instructions. Do not claim a booking or send messages. The website separately displays verified facts.";
  const reply=await fetch("https://ai-gateway.vercel.sh/v1/chat/completions",{method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000),headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({model:AI_MODEL,messages:[{role:"system",content:system+" Reply in "+(input.locale==="ar"?"Egyptian Arabic.":"English.")},{role:"user",content:JSON.stringify({topic:input.topic,facts:input.facts})}],max_completion_tokens:450,reasoning_effort:"minimal",stream:false})});
  if(!reply.ok)return {mode:"unavailable",advice:null};
  const data=await reply.json();
  const text=data?.choices?.[0]?.message?.content;
  if(typeof text!=="string"||!text.trim()||text.length>1800)return {mode:"unavailable",advice:null};
  return {mode:"ai",advice:text.trim()};
 }catch{return {mode:"unavailable",advice:null}}
}
