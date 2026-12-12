import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { assertSigningSecret } from "./auth";
import { prisma } from "./prisma";
import { Prisma } from "@prisma/client";

export const PUBLIC_WINDOW_MS=15*60*1000;
export const PUBLIC_LIMITS={bookingIp:30,bookingPhone:8,bookingEmail:8,waitlistIp:30,waitlistPhone:6,couponIp:40,proofIp:30,proofBooking:8} as const;
export const MAX_UNVERIFIED_BOOKINGS=3;

export function rateKey(scope:string,key:string,bucket:number){
 return createHmac("sha256",assertSigningSecret()).update(JSON.stringify(["public-v1",scope,key,bucket])).digest("hex");
}
export async function takePublicLimit(scope:string,key:string,maximum:number,now=new Date()){
 const bucket=Math.floor(now.getTime()/PUBLIC_WINDOW_MS);
 const id=rateKey(scope,key,bucket);
 const expires=new Date((bucket+1)*PUBLIC_WINDOW_MS);
 const rows=await prisma.$queryRaw<{id:string}[]>`
 INSERT INTO public."PublicRateLimit" (id,hits,"expiresAt") VALUES (${id},1,${expires})
 ON CONFLICT (id) DO UPDATE SET hits="PublicRateLimit".hits+1
 WHERE "PublicRateLimit".hits<${maximum} RETURNING id
 `;
 // Bounded cleanup; limits remain atomic across serverless instances.
 if(Math.random()<0.02){
  await prisma.$executeRaw`DELETE FROM public."PublicRateLimit" WHERE id IN (SELECT id FROM public."PublicRateLimit" WHERE "expiresAt"<${new Date(now.getTime()-PUBLIC_WINDOW_MS)} ORDER BY "expiresAt" LIMIT 500)`.catch(()=>{});
 }
 return rows.length===1;
}
async function trustedIp(){
 if(process.env.VERCEL!=="1")return null;
 try {
  const h=await headers();
  const ip=(h.get("x-vercel-forwarded-for")??"").trim();
  return isIP(ip)?ip:null;
 }catch(error){
  // Existing isolated build QA calls server functions without a browser request.
  if(process.env.VERCEL_ENV==="preview"&&process.env.VERCEL_GIT_COMMIT_REF==="vock-portfolio-v2"&&
   ["VOCK_STAGING_STABILITY_TEST","VOCK_STAGING_PRICING_TEST","VOCK_STAGING_ANTISPAM_TEST","VOCK_STAGING_WRITE_LOAD_TEST"].some(k=>process.env[k]==="20261204")&&
   error instanceof Error&&/outside a request scope/i.test(error.message))return null;
  throw error;
 }
}
export async function limitIp(scope:string,max:number){
 const ip=await trustedIp();
 return !ip||await takePublicLimit(scope,ip,max);
}
export async function unverifiedBookingLimit(tx:Prisma.TransactionClient,phone:string,email:string,now=new Date()){
 const active=await tx.booking.count({where:{
  OR:[{customerPhone:phone},{customerEmail:{equals:email,mode:"insensitive"}}],
  date:{gte:new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate())-86400000)},
  AND:[{OR:[{status:"pending_verification"},{status:"pending_deposit",createdAt:{gte:new Date(now.getTime()-7200000)}}]}]
 }});
 return active<MAX_UNVERIFIED_BOOKINGS;
}

export async function takeBookingLimits(phone:string,email:string,now=new Date()){
 const ip=await trustedIp(),bucket=Math.floor(now.getTime()/PUBLIC_WINDOW_MS),expires=new Date((bucket+1)*PUBLIC_WINDOW_MS);
 const entries=[{id:rateKey("booking-phone",phone,bucket),max:PUBLIC_LIMITS.bookingPhone},{id:rateKey("booking-email",email.toLowerCase(),bucket),max:PUBLIC_LIMITS.bookingEmail},...(ip?[{id:rateKey("booking-ip",ip,bucket),max:PUBLIC_LIMITS.bookingIp}]:[])].sort((a,b)=>a.id.localeCompare(b.id));
 const values=Prisma.join(entries.map(e=>Prisma.sql`(${e.id}::text,${e.max}::integer)`));
 const rows=await prisma.$queryRaw<{id:string}[]>`
 WITH entries(id,max_hits) AS (VALUES ${values})
 INSERT INTO public."PublicRateLimit" (id,hits,"expiresAt")
 SELECT id,1,${expires} FROM entries ORDER BY id
 ON CONFLICT (id) DO UPDATE SET hits="PublicRateLimit".hits+1
 WHERE "PublicRateLimit".hits < (SELECT max_hits FROM entries WHERE entries.id="PublicRateLimit".id)
 RETURNING id`;
 if(Math.random()<0.02)await prisma.$executeRaw`DELETE FROM public."PublicRateLimit" WHERE id IN (SELECT id FROM public."PublicRateLimit" WHERE "expiresAt"<${new Date(now.getTime()-PUBLIC_WINDOW_MS)} ORDER BY "expiresAt" LIMIT 500)`.catch(()=>{});
 return rows.length===entries.length;
}
