import {randomUUID,createHmac,timingSafeEqual} from "node:crypto";
import {assertSigningSecret} from "./auth";
import {prisma} from "./prisma";
import type {Audience,Topic} from "./ai-foundation-policy";
const sign=(s:string)=>createHmac("sha256",assertSigningSecret()).update("bulbul-rating-v1:"+s).digest("hex");
export function ticket(a:Audience,t:Topic){
 const body=[a,t,Date.now()+1800000,randomUUID()].join(".");
 return body+"."+sign(body);
}
export function validateTicket(token:string){
 const parts=token.split(".");
 if(parts.length!==5)return null;
 const [audience,topic,exp,id,sig]=parts;
 if(!/^[a-f0-9]{64}$/.test(sig)||!timingSafeEqual(Buffer.from(sig),Buffer.from(sign(parts.slice(0,4).join("."))))||Date.now()>=Number(exp))return null;
 return {audience,topic,id:sign(id),expiresAt:new Date(Number(exp))};
}
export const votes=["helpful","misread","incorrect","repeated","verbose","other"] as const;
export async function qualityEvent(audience:string,topic:string,kind:string,once?:{id:string;expiresAt:Date}){
 const hour=new Date(Math.floor(Date.now()/3600000)*3600000),outcome="quality_"+kind;
 const increment=prisma.$executeRaw`INSERT INTO public."AiUsageHour" (hour,audience,topic,outcome,hits) VALUES (${hour},${audience},${topic},${outcome},1) ON CONFLICT(hour,audience,topic,outcome) DO UPDATE SET hits="AiUsageHour".hits+1`;
 if(!once)return await increment;
 return await prisma.$transaction([prisma.publicRateLimit.create({data:{id:once.id,hits:1,expiresAt:once.expiresAt}}),increment]);
}
