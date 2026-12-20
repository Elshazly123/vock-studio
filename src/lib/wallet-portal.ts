"use server";
import {cookies} from "next/headers";
import {prisma} from "./prisma";
import {privateCookie,signAccess,verifyWalletAccess} from "./auth";
import {normalizeWalletCode,normalizeWalletPhone,CODE_TTL_SECONDS} from "./wallet-policy";
import {limitIp,takePublicLimit} from "./public-limits";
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
 const w=await prisma.hoursWallet.findUnique({where:{id:s.walletId},select:{customerName:true,serviceKey:true,totalHours:true,remainingHours:true,expiresAt:true,info:{select:{label:true,version:true}},
  entries:{where:{kind:"redeem"},orderBy:{createdAt:"desc"},take:40,select:{booking:{select:{id:true,date:true,startTime:true,tierHours:true,status:true,set:{select:{name:true,nameEn:true}}}}}}}});
 if(!w||w.info?.version!==s.version)return null;
 return {serviceKey:w.serviceKey,name:w.customerName.split(/\s+/)[0],label:w.info.label,total:w.totalHours,remaining:w.remainingHours,expiresAt:w.expiresAt.toISOString(),
  bookings:w.entries.flatMap(e=>e.booking?[{...e.booking,date:e.booking.date.toISOString().slice(0,10)}]:[])};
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
 const access=await lookupWalletAccess(prisma,code,p);
 if(!access)return {error:generic};
 (await cookies()).set(cookie,signAccess("wallet",access.walletId,CODE_TTL_SECONDS,access.version),{...privateCookie,maxAge:CODE_TTL_SECONDS,path:"/"});
 return {ok:true};
}
export async function logoutWalletPortal(){(await cookies()).set(cookie,"",{...privateCookie,path:"/",maxAge:0});return {ok:true};}

