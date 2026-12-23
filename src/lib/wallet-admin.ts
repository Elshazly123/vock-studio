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
import {fromZonedTime,formatInTimeZone} from "date-fns-tz";
import {quoteWalletInput,convertQuoteWalletInTransaction,walletLifecycleInput,changeWalletInTransaction} from "./wallet-operations";
import {recordIncident,observed} from "./incidents";
import {revalidatePath} from "next/cache";
async function access(sell=false){
 const u=await getCurrentUser();
 if(!u?.canBookings||(sell&&!u.canPricing&&!u.isOwner))throw Error("Forbidden");
 return u;
}
const name=z.string().trim().min(2).max(100);
const custom=z.object({id:recordId.optional(),name,hours:z.number().int(),price:z.number(),validityDays:z.number().int().min(1).max(3650).nullable().optional()}).refine(v=>validCustomPackage(v.hours,v.price));
export async function listWalletOffers(){
 await access();
 return prisma.internalHoursOffer.findMany({where:{archivedAt:null},take:106,orderBy:[{serviceKey:"desc"},{active:"desc"},{createdAt:"desc"}],select:{id:true,name:true,hours:true,price:true,validityDays:true,serviceKey:true,active:true}});
}
export async function saveWalletOffer(input:unknown){
 const u=await access(true);const {id,...v}=custom.parse(input);
 const result=await serializable(async tx=>{
  if(id)await tx.internalHoursOffer.update({where:{id,serviceKey:"location",archivedAt:null},data:v,select:{id:true}});
  else await tx.internalHoursOffer.create({data:{...v,serviceKey:"location"},select:{id:true}});
  await tx.accountAudit.create({data:{actorId:u.id,event:id?"wallet.offer_updated":"wallet.offer_created"},select:{id:true}});
  return {ok:true};
 });revalidatePath("/pricing");return result;
}
export async function setWalletOfferActive(id:unknown,active:unknown){
 const u=await access(true);const key=recordId.parse(id),value=z.boolean().parse(active);
 const result=await serializable(async tx=>{
  await tx.internalHoursOffer.update({where:{id:key,serviceKey:"location",archivedAt:null},data:{active:value},select:{id:true}});
  await tx.accountAudit.create({data:{actorId:u.id,event:"wallet.offer_updated"},select:{id:true}});
  return {ok:true};
 });revalidatePath("/pricing");return result;
}
export async function configureProductionPackage(input:unknown){
 const u=await access(true);
 const v=z.object({serviceKey:z.enum(["reels","podcast"]),hours:z.number().int().refine(allowedProductionHours),price:z.number(),validityDays:z.number().int().min(1).max(3650),active:z.boolean()}).refine(x=>validCustomPackage(x.hours,x.price)).parse(input);
 const id=productionPackageId(v.serviceKey,v.hours),name=walletServiceLabel(v.serviceKey)+" – "+v.hours+" ساعة";
 const result=await serializable(async tx=>{
  await tx.internalHoursOffer.upsert({where:{id},create:{id,name,...v},update:{name,price:v.price,validityDays:v.validityDays,active:v.active,archivedAt:null},select:{id:true}});
  await tx.accountAudit.create({data:{actorId:u.id,event:"wallet.offer_updated"},select:{id:true}});
  return {ok:true};
 });revalidatePath("/pricing");return result;
}
export async function listWalletAccounts(input:unknown){
 await access();const v=z.object({search:z.string().trim().max(100),offset:z.number().int().min(0).max(100000),expiring:z.boolean(),expiryDays:z.union([z.literal(1),z.literal(3),z.literal(7)]).default(7),service:z.enum(["all","location","reels","podcast"]).default("all"),status:z.enum(["all","active","frozen","closed","expired","empty"]).default("all")}).parse(input);
 const now=new Date();
 const where:Prisma.HoursWalletWhereInput={...(v.search?{OR:[{customerName:{contains:v.search,mode:"insensitive"}},{customerPhone:{contains:v.search}},{id:v.search}]}:{}),...(v.service==="all"?{}:{serviceKey:v.service})};
 if(v.expiring)Object.assign(where,{remainingHours:{gt:0},expiresAt:{gt:now,lte:new Date(now.getTime()+v.expiryDays*86400000)},info:{is:{state:"active"}}});
 else if(v.status==="active")Object.assign(where,{remainingHours:{gt:0},expiresAt:{gt:now},info:{is:{state:"active"}}});
 else if(v.status==="expired")Object.assign(where,{expiresAt:{lte:now},info:{is:{state:"active"}}});
 else if(v.status==="empty")Object.assign(where,{remainingHours:0,expiresAt:{gt:now},info:{is:{state:"active"}}});
 else if(v.status!=="all")Object.assign(where,{info:{is:{state:v.status}}});
 return observed("wallet.directory",async()=>{
 const rows=await prisma.hoursWallet.findMany({where,
 orderBy:[{createdAt:"desc"},{id:"desc"}],skip:v.offset,take:31,select:{id:true,serviceKey:true,customerName:true,customerPhone:true,customerEmail:true,totalHours:true,remainingHours:true,paidAmount:true,expiresAt:true,createdAt:true,
 info:{select:{label:true,renewedFromId:true,version:true,state:true,quoteId:true,frozenAt:true}},
 events:{where:{event:"reminder_contacted"},orderBy:{createdAt:"desc"},take:1,select:{createdAt:true}}}});
 return {more:rows.length>30,rows:rows.slice(0,30).map(({events,...w})=>({...w,expiresAt:w.expiresAt.toISOString(),createdAt:w.createdAt.toISOString(),info:w.info?{...w.info,frozenAt:w.info.frozenAt?.toISOString()??null}:null,lastContact:events[0]?.createdAt.toISOString()??null}))};
 });
}
export async function sellWallet(input:unknown):Promise<{ok?:boolean;error?:string;walletId?:string}>{
 const u=await access(),v=walletSaleInput.parse(input);
 // Only a pricing manager can negotiate a custom location lot. Production packages always use the stored price.
 if(v.offer.kind==="custom"&&!u.canPricing&&!u.isOwner)throw Error("Forbidden");
 try{return await serializable(tx=>sellWalletInTransaction(tx,v,u.id))}catch(e){await recordIncident("wallet.sale",e);return {error:"تعذر تسجيل البيع؛ راجع الأرصدة قبل المحاولة"}}
}
export async function issueWalletCode(input:unknown){
 const u=await access(),id=recordId.parse(input),code=generateWalletCode();
 await observed("wallet.code",()=>serializable(tx=>issueWalletCodeInTransaction(tx,id,code,u.id)));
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
 return observed("wallet.overview",async()=>{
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
 });
}
export async function walletAvailableSlots(input:unknown){
 await access();const v=z.object({id:recordId,setId:recordId,date:day,hours:z.number().int().min(1).max(12)}).parse(input);
 const w=await prisma.hoursWallet.findUnique({where:{id:v.id},select:{remainingHours:true,expiresAt:true,info:{select:{state:true}}}});
 if(!w||w.info?.state!=="active"||w.remainingHours<v.hours)return [];
 const a=await availabilitySnapshot(v.setId,v.date);if(!a.active)return [];
 return DAILY_SLOTS.filter(start=>isFutureBookingSlot(v.date,start)&&!overlapsBlockedDay(start,v.hours,a.blocked)&&!a.existing.some(other=>conflictsWithTurnover(start,v.hours,other))&&fromZonedTime(v.date+"T"+start+":00","Africa/Cairo").getTime()+v.hours*3600000<=w.expiresAt.getTime());
}

export async function loadWalletAdminHistory(input:unknown){
 await access();
 const v=z.object({id:recordId,kind:z.enum(["hours","payments","events"]),page:z.number().int().min(0).max(10000)}).parse(input),skip=v.page*20,take=21;
 const orderBy=[{createdAt:"desc" as const},{id:"desc" as const}];
 return observed("wallet.history",async()=>{
 let rows:{id:string;kind:string;createdAt:Date;actorId:string;hours:number|null;amountCents:number|null;method:string|null;reference:string|null;reason:string|null;bookingId:string|null}[];
 if(v.kind==="hours")rows=(await prisma.hoursEntry.findMany({where:{walletId:v.id},orderBy,skip,take})).map(r=>({...r,amountCents:null,method:null,reference:null,reason:null}));
 else if(v.kind==="payments")rows=(await prisma.walletPayment.findMany({where:{walletId:v.id},orderBy,skip,take})).map(r=>({...r,hours:null,bookingId:null}));
 else rows=(await prisma.walletEvent.findMany({where:{walletId:v.id},orderBy,skip,take})).map(r=>({id:r.id,kind:r.event,createdAt:r.createdAt,actorId:r.actorId,hours:null,amountCents:null,method:null,reference:null,reason:r.details&&typeof r.details==="object"&&!Array.isArray(r.details)&&typeof r.details.reason==="string"?r.details.reason:null,bookingId:null}));
 const people=await prisma.teamMember.findMany({where:{id:{in:[...new Set(rows.map(r=>r.actorId))]}},select:{id:true,name:true}});
 return {more:rows.length>20,rows:rows.slice(0,20).map(r=>({...r,createdAt:r.createdAt.toISOString(),actor:people.find(p=>p.id===r.actorId)?.name??"—"}))};
 });
}
export async function recordWalletReminder(input:unknown){
 const u=await access(),v=z.object({id:recordId,channel:z.enum(["whatsapp","phone","other"])}).parse(input);
 return observed("wallet.reminder",()=>serializable(async tx=>{
  const now=new Date(),today=fromZonedTime(formatInTimeZone(now,"Africa/Cairo","yyyy-MM-dd")+"T00:00:00","Africa/Cairo");
  const w=await tx.hoursWallet.findUnique({where:{id:v.id},select:{remainingHours:true,expiresAt:true,info:{select:{state:true}}}});
  if(!w||w.info?.state!=="active"||w.remainingHours<=0||w.expiresAt<=now||w.expiresAt.getTime()>now.getTime()+7*86400000)return {error:"الباقة ليست ضمن تنبيهات الصلاحية الحالية"};
  if(await tx.walletEvent.findFirst({where:{walletId:v.id,event:"reminder_contacted",createdAt:{gte:today}},select:{id:true}}))return {ok:true};
  await tx.walletEvent.create({data:{walletId:v.id,event:"reminder_contacted",actorId:u.id,details:{reason:"تأكيد الموظف للتواصل يدويًا",channel:v.channel}}});return {ok:true};
 }));
}


export async function deleteWalletOffer(id:unknown){
 const u=await access(true),key=recordId.parse(id);
 // Offers are catalog definitions only; sold wallets carry independent snapshots (hours, price and label).
 await serializable(async tx=>{
  const result=await tx.internalHoursOffer.updateMany({where:{id:key,archivedAt:null},data:{active:false,archivedAt:new Date()}});
  if(result.count)await tx.accountAudit.create({data:{actorId:u.id,event:"wallet.offer_deleted"}});
 });
 revalidatePath("/pricing");revalidatePath("/");return {ok:true};
}
