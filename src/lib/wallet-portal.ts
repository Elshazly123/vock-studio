"use server";
import {cookies} from "next/headers";
import {prisma} from "./prisma";
import {privateCookie,assertSigningSecret,verifyWalletAccess} from "./auth";
import {normalizeWalletCode,normalizeWalletPhone} from "./wallet-policy";
import {limitIp,takePublicLimit} from "./public-limits";
import {recordIncident} from "./incidents";
import {lookupWalletAccess} from "./wallet-core";
import {addWalletGrant,selectWalletGrants,signWalletSession,verifyWalletSession,WALLET_SESSION_SECONDS,WALLET_SESSION_MAX,type WalletSession} from "./wallet-session";
import {z} from "zod";
const cookie="vock_hours_session";
const generic="الكود أو رقم الموبايل غير صحيح، أو حاول بعد قليل.";
const nowSeconds=()=>Math.floor(Date.now()/1000);
async function session(){
 const raw=(await cookies()).get(cookie)?.value,secret=assertSigningSecret();
 let s=verifyWalletSession(raw,secret);
 // Accept a previously issued, still-valid single-wallet cookie, without extending its expiry.
 if(!s&&raw){const old=verifyWalletAccess(raw);if(old){try{const exp=JSON.parse(Buffer.from(raw.split(".")[0],"base64url").toString("utf8")).exp;
  if(Number.isSafeInteger(exp)&&exp>nowSeconds()&&exp<=nowSeconds()+WALLET_SESSION_SECONDS+5)s={exp,grants:[{id:old.id,version:old.version}]} }catch{}}}
 if(!s)return null;
 const rows=await prisma.hoursWalletInfo.findMany({where:{walletId:{in:s.grants.map(g=>g.id)},codeHash:{not:null}},select:{walletId:true,version:true,label:true,state:true,wallet:{select:{customerPhone:true,customerName:true,serviceKey:true,totalHours:true,remainingHours:true,expiresAt:true,paidAmount:true,createdAt:true,payments:{where:{kind:"refund"},select:{amountCents:true},take:1}}}}});
 const verified=selectWalletGrants(s,rows);
 if(!verified.length)return null;
 return {exp:s.exp,rows:verified,grants:verified.map(r=>({id:r.walletId,version:r.version}))};
}
async function setSession(s:WalletSession){
 const maxAge=s.exp-nowSeconds();if(maxAge<=0)throw Error("Session expired");
 (await cookies()).set(cookie,signWalletSession(s,assertSigningSecret()),{...privateCookie,maxAge,path:"/"});
}
export async function readWalletPortal(){
 const s=await session();if(!s)return null;
 return {name:s.rows[0].wallet.customerName.split(/\s+/)[0],expiresAt:s.exp*1000,limit:WALLET_SESSION_MAX,wallets:s.rows.map(({walletId,label,state,wallet:w})=>({id:walletId,label,state,serviceKey:w.serviceKey,total:w.totalHours,remaining:w.remainingHours,expiry:w.expiresAt.toISOString(),purchased:w.createdAt.toISOString(),paidAmount:w.paidAmount,refund:(w.payments[0]?.amountCents??0)/100}))};
}
async function checkCredential(codeInput:unknown,phone:string){
 if(!await limitIp("wallet-access-ip",12))return {error:"محاولات كثيرة. حاول بعد قليل (حتى 15 دقيقة)."};
 const code=normalizeWalletCode(codeInput);
 if(!code)return {error:"تأكد من نسخ كود الباقة كاملًا، يبدأ بـ VK- ويحتوي على 32 رقمًا أو حرفًا بعده."};
 if(!await takePublicLimit("wallet-access-phone",phone,8))return {error:"محاولات كثيرة. حاول بعد قليل (حتى 15 دقيقة)."};
 try{const a=await lookupWalletAccess(prisma,code,phone);return a?{access:a}:{error:generic}}catch(e){await recordIncident("wallet.lookup",e);return {error:"تعذر الاستعلام الآن، حاول بعد قليل."}}
}
export async function loginWalletPortal(input:unknown){
 if(!input||typeof input!=="object")return {error:generic};
 const v=input as {code?:unknown;phone?:unknown},p=normalizeWalletPhone(v.phone);
 if(!p){if(!await limitIp("wallet-access-ip",12))return {error:"محاولات كثيرة. حاول بعد قليل."};return {error:"اكتب رقم موبايل مصري صحيح، مثل 01xxxxxxxxx."}}
 const r=await checkCredential(v.code,p);if(!r.access)return {error:r.error??generic};
 await setSession({grants:[{id:r.access.walletId,version:r.access.version}],exp:nowSeconds()+WALLET_SESSION_SECONDS});
 return {ok:true,id:r.access.walletId};
}
export async function linkWalletPortal(code:unknown){
 const s=await session();if(!s)return {error:"انتهت الجلسة، ادخل بالكود والموبايل من جديد."};
 const r=await checkCredential(code,s.rows[0].wallet.customerPhone);if(!r.access)return {error:r.error??generic};
 const updated=addWalletGrant({exp:s.exp,grants:s.grants},{id:r.access.walletId,version:r.access.version});
 if(!updated)return {error:"وصلت للحد الأقصى من الباقات في الجلسة."};
 await setSession(updated);return {ok:true,id:r.access.walletId};
}
export async function logoutWalletPortal(){(await cookies()).set(cookie,"",{...privateCookie,path:"/",maxAge:0});return {ok:true};}
const historyInput=z.object({id:z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),kind:z.enum(["movements","bookings","events"]),page:z.number().int().min(0).max(10000)});
export async function loadWalletPortalHistory(input:unknown){
 const p=historyInput.safeParse(input);if(!p.success)return null;
 const s=await session(),v=p.data;
 if(!s?.rows.some(x=>x.walletId===v.id))return null;
 const skip=v.page*20,take=21;
 if(v.kind==="events"){
  const rows=await prisma.walletEvent.findMany({where:{walletId:v.id,event:{in:["freeze","resume","extend","close"]}},orderBy:[{createdAt:"desc"},{id:"desc"}],skip,take,select:{id:true,event:true,createdAt:true}});
  return {more:rows.length>20,rows:rows.slice(0,20).map(r=>({id:r.id,kind:r.event,date:r.createdAt.toISOString(),hours:null,booking:null}))};
 }
 const rows=await prisma.hoursEntry.findMany({where:{walletId:v.id,...(v.kind==="bookings"?{kind:"redeem",booking:{isNot:null}}:{})},orderBy:[{createdAt:"desc"},{id:"desc"}],skip,take,select:{id:true,kind:true,hours:true,createdAt:true,booking:{select:{date:true,startTime:true,tierHours:true,status:true,set:{select:{name:true}}}}}});
 return {more:rows.length>20,rows:rows.slice(0,20).map(r=>({id:r.id,kind:r.kind,date:r.createdAt.toISOString(),hours:r.hours,booking:r.booking?{...r.booking,date:r.booking.date.toISOString().slice(0,10)}:null}))};
}
