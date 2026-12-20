"use server";
import {prisma} from "./prisma";
import {getCurrentUser} from "./session";
import {recordId,serializable,day,availabilitySnapshot,conflictsWithTurnover,overlapsBlockedDay,isFutureBookingSlot} from "./booking-rules";
import {generateWalletCode,validCustomPackage} from "./wallet-policy";
import {allowedProductionHours,productionPackageId,walletServiceLabel} from "./wallet-display";
import {walletSaleInput,sellWalletInTransaction,issueWalletCodeInTransaction} from "./wallet-core";
import {z} from "zod";
import {DAILY_SLOTS} from "./types";
import type {Prisma} from "@prisma/client";
import {fromZonedTime} from "date-fns-tz";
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
 await access();const v=z.object({search:z.string().trim().max(100),offset:z.number().int().min(0).max(100000),expiring:z.boolean(),service:z.enum(["all","location","reels","podcast"]).default("all"),status:z.enum(["all","active","frozen","closed","expired","empty"]).default("all")}).parse(input);
 const now=new Date();
 const where:Prisma.HoursWalletWhereInput={...(v.search?{OR:[{customerName:{contains:v.search,mode:"insensitive"}},{customerPhone:{contains:v.search}}]}:{}),...(v.service==="all"?{}:{serviceKey:v.service})};
 if(v.expiring)Object.assign(where,{remainingHours:{gt:0},expiresAt:{gt:now,lte:new Date(now.getTime()+7*86400000)},info:{is:{state:"active"}}});
 else if(v.status==="active")Object.assign(where,{remainingHours:{gt:0},expiresAt:{gt:now},info:{is:{state:"active"}}});
 else if(v.status==="expired")Object.assign(where,{expiresAt:{lte:now},info:{is:{state:"active"}}});
 else if(v.status==="empty")Object.assign(where,{remainingHours:0,expiresAt:{gt:now},info:{is:{state:"active"}}});
 else if(v.status!=="all")Object.assign(where,{info:{is:{state:v.status}}});
 const rows=await prisma.hoursWallet.findMany({where,
 orderBy:[{createdAt:"desc"},{id:"desc"}],skip:v.offset,take:31,select:{id:true,serviceKey:true,customerName:true,customerPhone:true,customerEmail:true,totalHours:true,remainingHours:true,paidAmount:true,expiresAt:true,createdAt:true,
 info:{select:{label:true,renewedFromId:true,version:true,state:true,quoteId:true,frozenAt:true}},
 payments:{orderBy:{createdAt:"desc"},take:10,select:{kind:true,amountCents:true,method:true,reference:true,createdAt:true,actorId:true}},
 events:{orderBy:{createdAt:"desc"},take:20,select:{event:true,details:true,actorId:true,createdAt:true}},
 entries:{orderBy:{createdAt:"desc"},take:10,select:{id:true,kind:true,hours:true,bookingId:true,createdAt:true,actorId:true}}}});
 const actors=[...new Set(rows.flatMap(w=>[...w.entries,...w.payments,...w.events].map(e=>e.actorId)))];
 const staff=await prisma.teamMember.findMany({where:{id:{in:actors}},select:{id:true,name:true}});const name=(id:string)=>staff.find(x=>x.id===id)?.name??"—";
 return {more:rows.length>30,rows:rows.slice(0,30).map(w=>({...w,expiresAt:w.expiresAt.toISOString(),createdAt:w.createdAt.toISOString(),info:w.info?{...w.info,frozenAt:w.info.frozenAt?.toISOString()??null}:null,entries:w.entries.map(e=>({...e,actor:name(e.actorId),createdAt:e.createdAt.toISOString()})),payments:w.payments.map(e=>({...e,actor:name(e.actorId),createdAt:e.createdAt.toISOString()})),events:w.events.map(e=>({...e,actor:name(e.actorId),createdAt:e.createdAt.toISOString()}))}))};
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

export async function loadWalletOverview(){
 const u=await access();
 const rows=await prisma.$queryRaw<{service:string;count:number;active:number;frozen:number;closed:number;expiring:number;urgent:number;tomorrow:number;remaining:number;used:number;unusedValue:number}[]>`
 SELECT w."serviceKey" service,count(*)::int count,count(*) FILTER (WHERE i.state='active' AND w."expiresAt">now() AND w."remainingHours">0)::int active,
 count(*) FILTER (WHERE i.state='frozen')::int frozen,count(*) FILTER (WHERE i.state='closed')::int closed,
 count(*) FILTER (WHERE i.state='active' AND w."remainingHours">0 AND w."expiresAt">now() AND w."expiresAt"<=now()+interval '7 days')::int expiring,
 count(*) FILTER (WHERE i.state='active' AND w."remainingHours">0 AND w."expiresAt">now() AND w."expiresAt"<=now()+interval '3 days')::int urgent,
 count(*) FILTER (WHERE i.state='active' AND w."remainingHours">0 AND w."expiresAt">now() AND w."expiresAt"<=now()+interval '1 day')::int tomorrow,
 coalesce(sum(w."remainingHours") FILTER (WHERE i.state='frozen' OR (i.state='active' AND w."expiresAt">now())),0)::int remaining,
 coalesce(sum(w."totalHours"-w."remainingHours"),0)::int used,
 coalesce(sum(w."paidAmount"*w."remainingHours"/w."totalHours") FILTER (WHERE i.state='frozen' OR (i.state='active' AND w."expiresAt">now())),0)::float8 "unusedValue"
 FROM public."HoursWallet" w JOIN public."HoursWalletInfo" i ON i."walletId"=w.id GROUP BY w."serviceKey"`;
 const finance=u.isOwner?await prisma.$queryRaw<{service:string;sales:number;refunds:number}[]>`SELECT w."serviceKey" service,coalesce(sum(p."amountCents") FILTER(WHERE p.kind='payment'),0)::float8/100 sales,coalesce(sum(p."amountCents") FILTER(WHERE p.kind='refund'),0)::float8/100 refunds FROM public."WalletPayment" p JOIN public."HoursWallet" w ON w.id=p."walletId" GROUP BY w."serviceKey"`:null;
 return {rows:rows.map(({unusedValue,...r})=>({...r,unusedValue:u.isOwner?unusedValue:null})),finance};
}
export async function walletAvailableSlots(input:unknown){
 await access();const v=z.object({id:recordId,setId:recordId,date:day,hours:z.number().int().min(1).max(12)}).parse(input);
 const w=await prisma.hoursWallet.findUnique({where:{id:v.id},select:{remainingHours:true,expiresAt:true,info:{select:{state:true}}}});
 if(!w||w.info?.state!=="active"||w.remainingHours<v.hours)return [];
 const a=await availabilitySnapshot(v.setId,v.date);if(!a.active)return [];
 return DAILY_SLOTS.filter(start=>isFutureBookingSlot(v.date,start)&&!overlapsBlockedDay(start,v.hours,a.blocked)&&!a.existing.some(other=>conflictsWithTurnover(start,v.hours,other))&&fromZonedTime(v.date+"T"+start+":00","Africa/Cairo").getTime()+v.hours*3600000<=w.expiresAt.getTime());
}
