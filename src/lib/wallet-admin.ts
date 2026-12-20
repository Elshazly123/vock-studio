"use server";
import {prisma} from "./prisma";
import {getCurrentUser} from "./session";
import {recordId,serializable} from "./booking-rules";
import {generateWalletCode,validCustomPackage} from "./wallet-policy";
import {allowedProductionHours,productionPackageId,walletServiceLabel} from "./wallet-display";
import {walletSaleInput,sellWalletInTransaction,issueWalletCodeInTransaction} from "./wallet-core";
import {z} from "zod";
import {quoteWalletInput,convertQuoteWalletInTransaction,walletLifecycleInput,changeWalletInTransaction} from "./wallet-operations";
import {recordIncident} from "./incidents";
import {revalidatePath} from "next/cache";
async function access(sell=false){
 const u=await getCurrentUser();
 if(!u?.canBookings||(sell&&!u.canPricing&&!u.isOwner))throw Error("Forbidden");
 return u;
}
const name=z.string().trim().min(2).max(100);
const custom=z.object({name,hours:z.number().int(),price:z.number(),validityDays:z.number().int().min(1).max(3650).nullable().optional()}).refine(v=>validCustomPackage(v.hours,v.price));
export async function listWalletOffers(){
 await access();
 return prisma.internalHoursOffer.findMany({take:106,orderBy:[{serviceKey:"desc"},{active:"desc"},{createdAt:"desc"}],select:{id:true,name:true,hours:true,price:true,validityDays:true,serviceKey:true,active:true}});
}
export async function saveWalletOffer(input:unknown){
 const u=await access(true);const v=custom.parse(input);
 return serializable(async tx=>{
  await tx.internalHoursOffer.create({data:{...v,serviceKey:"location"},select:{id:true}});
  await tx.accountAudit.create({data:{actorId:u.id,event:"wallet.offer_created"},select:{id:true}});
  return {ok:true};
 });
}
export async function setWalletOfferActive(id:unknown,active:unknown){
 const u=await access(true);const key=recordId.parse(id),value=z.boolean().parse(active);
 return serializable(async tx=>{
  await tx.internalHoursOffer.update({where:{id:key,serviceKey:"location"},data:{active:value},select:{id:true}});
  await tx.accountAudit.create({data:{actorId:u.id,event:"wallet.offer_updated"},select:{id:true}});
  return {ok:true};
 });
}
export async function configureProductionPackage(input:unknown){
 const u=await access(true);
 const v=z.object({serviceKey:z.enum(["reels","podcast"]),hours:z.number().int().refine(allowedProductionHours),price:z.number(),validityDays:z.number().int().min(1).max(3650),active:z.boolean()}).refine(x=>validCustomPackage(x.hours,x.price)).parse(input);
 const id=productionPackageId(v.serviceKey,v.hours),name=walletServiceLabel(v.serviceKey)+" – "+v.hours+" ساعة";
 return serializable(async tx=>{
  await tx.internalHoursOffer.upsert({where:{id},create:{id,name,...v},update:{name,price:v.price,validityDays:v.validityDays,active:v.active},select:{id:true}});
  await tx.accountAudit.create({data:{actorId:u.id,event:"wallet.offer_updated"},select:{id:true}});
  return {ok:true};
 });
}
export async function listWalletAccounts(input:unknown){
 await access();const v=z.object({search:z.string().trim().max(100),offset:z.number().int().min(0).max(100000),expiring:z.boolean()}).parse(input);
 const now=new Date();
 const rows=await prisma.hoursWallet.findMany({where:{...(v.search?{OR:[{customerName:{contains:v.search,mode:"insensitive"}},{customerPhone:{contains:v.search}}]}:{}),
 ...(v.expiring?{remainingHours:{gt:0},expiresAt:{gt:now,lte:new Date(now.getTime()+7*86400000)}}:{})},
 orderBy:[{createdAt:"desc"},{id:"desc"}],skip:v.offset,take:31,select:{id:true,serviceKey:true,customerName:true,customerPhone:true,customerEmail:true,totalHours:true,remainingHours:true,paidAmount:true,expiresAt:true,createdAt:true,
 info:{select:{label:true,renewedFromId:true,version:true}},
 entries:{orderBy:{createdAt:"desc"},take:10,select:{id:true,kind:true,hours:true,bookingId:true,createdAt:true}}}});
 return {more:rows.length>30,rows:rows.slice(0,30).map(w=>({...w,expiresAt:w.expiresAt.toISOString(),createdAt:w.createdAt.toISOString(),entries:w.entries.map(e=>({...e,createdAt:e.createdAt.toISOString()}))}))};
}
export async function sellWallet(input:unknown):Promise<{ok?:boolean;error?:string;walletId?:string}>{
 const u=await access(),v=walletSaleInput.parse(input);
 // Only a pricing manager can negotiate a custom location lot. Production packages always use the stored price.
 if(v.offer.kind==="custom"&&!u.canPricing&&!u.isOwner)throw Error("Forbidden");
 try{return await serializable(tx=>sellWalletInTransaction(tx,v,u.id))}catch(e){await recordIncident("wallet.sale",e);return {error:"تعذر تسجيل البيع؛ راجع الأرصدة قبل المحاولة"}}
}
export async function issueWalletCode(input:unknown){
 const u=await access(),id=recordId.parse(input),code=generateWalletCode();
 await serializable(tx=>issueWalletCodeInTransaction(tx,id,code,u.id));
 return {code};
}


export async function convertQuoteToWallet(input:unknown){
 const u=await access();if(!u.isOwner&&!u.canQuotations)throw Error("Forbidden");
 const p=quoteWalletInput.safeParse(input);if(!p.success)return {error:"راجع رقم العميل والبريد وطريقة الدفع"};
 try{const r=await serializable(tx=>convertQuoteWalletInTransaction(tx,p.data,u.id));revalidatePath("/admin/quotations");return r}catch(e){await recordIncident("wallet.quote",e);return {error:"تعذر تحويل العرض، راجع الأرصدة قبل المحاولة"}}
}
export async function manageWallet(input:unknown){
 const u=await access();if(!u.isOwner)throw Error("Forbidden");
 const p=walletLifecycleInput.safeParse(input);if(!p.success)return {error:"راجع السبب والبيانات"};
 try{return await serializable(tx=>changeWalletInTransaction(tx,p.data,u.id))}catch(e){await recordIncident("wallet.manage",e);return {error:"تعذر تعديل الباقة؛ لم يتم حفظ التعديل"}}
}
