import {prisma} from "./prisma";
import {rateKey,takePublicLimit} from "./public-limits";
import {monthlyBucket,monthlyExpiry,MONTHLY_MODEL_CALLS} from "./ai-assistant-policy";
import {requestModel,type ModelInput,type Advice} from "./ai-model-transport";
import {recordAiUsage} from "./ai-foundation-store";
// Atomic global reservation using the existing rate-limit table.
// The DB control's zero allowance cannot be changed by the runtime role.
export async function reserveModelCall(limit:number,now=new Date()){
 if(!Number.isSafeInteger(limit)||limit<=0||limit>MONTHLY_MODEL_CALLS||!await takePublicLimit("ai-model-burst","global",8,now))return false;
 const id=rateKey("ai-model-month","global",monthlyBucket(now));
 const rows=await prisma.$queryRaw<{id:string}[]>`
 INSERT INTO public."PublicRateLimit" (id,hits,"expiresAt") VALUES (${id},1,${monthlyExpiry(now)})
 ON CONFLICT (id) DO UPDATE SET hits="PublicRateLimit".hits+1
 WHERE "PublicRateLimit".hits<${limit} RETURNING id`;
 return rows.length===1;
}
export async function getModelAdvice(input:ModelInput,oidc:string|null,limit:number):Promise<Advice>{
 if(!Number.isSafeInteger(limit)||limit<=0||limit>MONTHLY_MODEL_CALLS||process.env.VOCK_AI_MODEL_ENABLED!=="1")return {mode:"local",advice:null};
 // Only project OIDC credentials. API keys can bypass a project-scoped Gateway budget.
 const key=process.env.VERCEL_OIDC_TOKEN||(process.env.VERCEL==="1"?oidc:null);
 if(!key)return {mode:"unavailable",advice:null};
 try{
  if(!await reserveModelCall(limit))return {mode:"unavailable",advice:null};
  // Fail closed if usage reservation cannot be audited; no paid request then.
  await recordAiUsage(input.audience,input.topic,"model_reserved");
  return await requestModel(input,key)
 }catch{return {mode:"unavailable",advice:null}}
}
