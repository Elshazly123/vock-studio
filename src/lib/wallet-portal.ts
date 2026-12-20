"use server";
import {cookies} from "next/headers";
import {prisma} from "./prisma";
import {privateCookie,signAccess,verifyWalletAccess} from "./auth";
import {normalizeWalletCode,normalizeWalletPhone,CODE_TTL_SECONDS} from "./wallet-policy";
import {limitIp,takePublicLimit} from "./public-limits";
import {recordIncident} from "./incidents";
import {lookupWalletAccess} from "./wallet-core";
const cookie="vock_hours_session";
const generic="الكود أو رقم الموبايل غير صحيح، أو حاول بعد قليل.";
async function session(){
 const token=verifyWalletAccess((await cookies()).get(cookie)?.value);
 if(!token)return null;
 return prisma.hoursWalletInfo.findFirst({where:{walletId:token.id,version:token.version,codeHash:{not:null}},select:{walletId:true,version:true}});
}
export async function readWalletPortal(){
 const s=await session();if(!s)return null;
 const w=await prisma.hoursWallet.findUnique({where:{id:s.walletId},select:{customerName:true,serviceKey:true,totalHours:true,remainingHours:true,expiresAt:true,info:{select:{label:true,version:true,state:true}},paidAmount:true,createdAt:true,
  payments:{select:{kind:true,amountCents:true},orderBy:{createdAt:"desc"},take:2},
  events:{select:{event:true,createdAt:true},orderBy:{createdAt:"desc"},take:20},
  entries:{orderBy:{createdAt:"desc"},take:40,select:{id:true,kind:true,hours:true,createdAt:true,booking:{select:{id:true,date:true,startTime:true,tierHours:true,status:true,set:{select:{name:true,nameEn:true}}}}}}}});
 if(!w||w.info?.version!==s.version)return null;
 return {serviceKey:w.serviceKey,state:w.info.state,paidAmount:w.paidAmount,refund:w.payments.filter(p=>p.kind==="refund").reduce((n,p)=>n+p.amountCents,0)/100,purchased:w.createdAt.toISOString(),movements:w.entries.map(e=>({id:e.id,kind:e.kind,hours:e.hours,date:e.createdAt.toISOString()})),events:w.events.map(e=>({event:e.event,date:e.createdAt.toISOString()})),name:w.customerName.split(/\s+/)[0],label:w.info.label,total:w.totalHours,remaining:w.remainingHours,expiresAt:w.expiresAt.toISOString(),
  bookings:w.entries.flatMap(e=>e.booking&&e.kind==="redeem"?[{...e.booking,date:e.booking.date.toISOString().slice(0,10)}]:[])};
}
export async function loginWalletPortal(input:unknown){
 if(!input||typeof input!=="object")return {error:generic};
 const v=input as {code?:unknown;phone?:unknown};
 const code=normalizeWalletCode(v.code),p=normalizeWalletPhone(v.phone);
 // Syntax errors do not reveal account existence. Never log credentials.
 if(!await limitIp("wallet-access-ip",12))return {error:"محاولات كثيرة. حاول بعد قليل (حتى 15 دقيقة)."};
 if(!code)return {error:"تأكد من نسخ كود الباقة كاملًا، يبدأ بـ VK- ويحتوي على 32 رقمًا أو حرفًا بعده."};
 if(!p)return {error:"اكتب رقم موبايل مصري صحيح، مثل 01xxxxxxxxx أو +20."};
 if(!await takePublicLimit("wallet-access-phone",p,8))return {error:"محاولات كثيرة. حاول بعد قليل (حتى 15 دقيقة)."};
 let access;try{access=await lookupWalletAccess(prisma,code,p)}catch(e){await recordIncident("wallet.lookup",e);return {error:"تعذر الاستعلام الآن، حاول بعد قليل."}}
 if(!access)return {error:generic};
 (await cookies()).set(cookie,signAccess("wallet",access.walletId,CODE_TTL_SECONDS,access.version),{...privateCookie,maxAge:CODE_TTL_SECONDS,path:"/"});
 return {ok:true};
}
export async function logoutWalletPortal(){(await cookies()).set(cookie,"",{...privateCookie,path:"/",maxAge:0});return {ok:true};}

