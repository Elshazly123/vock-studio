import type {Prisma} from "@prisma/client";
import {z} from "zod";
import {fromZonedTime,formatInTimeZone} from "date-fns-tz";
import {day,recordId,phone,studioToday} from "./booking-rules";
import {expiryFromDays,walletServiceLabel} from "./wallet-display";
import {walletRefundLimit} from "./wallet-finance-policy";
import {normalizeWalletPhone} from "./wallet-input";
export const walletPaymentMethods=["cash","instapay","bank_transfer","card","wallet","other"] as const;
export const walletPaymentInput=z.object({method:z.enum(walletPaymentMethods),reference:z.string().trim().max(120).default("")});
export const quoteWalletTerms=z.object({serviceKey:z.enum(["reels","podcast"]),hours:z.number().int().min(21).max(1000),validityDays:z.number().int().min(1).max(3650)});
export const quoteWalletInput=z.object({quoteId:recordId,customerPhone:z.string().transform(normalizeWalletPhone).pipe(phone),customerEmail:z.string().trim().email().max(254),paymentConfirmed:z.literal(true),payment:walletPaymentInput});
export async function recordWalletSale(tx:Prisma.TransactionClient,v:{id:string;price:number;actorId:string;payment:z.infer<typeof walletPaymentInput>;quoteId?:string}){
 await tx.walletPayment.create({data:{id:"sale-"+v.id,walletId:v.id,kind:"payment",amountCents:Math.round(v.price*100),actorId:v.actorId,...v.payment}});
 await tx.walletEvent.create({data:{walletId:v.id,event:"sold",actorId:v.actorId,details:{priceCents:Math.round(v.price*100),...(v.quoteId?{quoteId:v.quoteId}:{})}}});
}
export async function convertQuoteWalletInTransaction(tx:Prisma.TransactionClient,v:z.infer<typeof quoteWalletInput>,actorId:string){
 const q=await tx.quotation.findUnique({where:{id:v.quoteId}});
 if(!q||q.status!=="accepted")return {error:"العرض غير مقبول"};
 const existing=await tx.hoursWalletInfo.findUnique({where:{quoteId:q.id},select:{walletId:true,wallet:{select:{customerPhone:true,customerEmail:true}}}});
 if(existing)return existing.wallet.customerPhone===v.customerPhone&&existing.wallet.customerEmail===v.customerEmail?{ok:true,walletId:existing.walletId}:{error:"العرض مرتبط بعميل آخر"};
 if(await tx.studioQuote.findUnique({where:{quote:q.id}}))return {error:"العرض مرتبط بحجز بالفعل"};
 const terms=quoteWalletTerms.safeParse({serviceKey:q.walletServiceKey,hours:q.walletHours,validityDays:q.walletValidityDays});
 if(!terms.success||!Number.isSafeInteger(q.total)||q.total<=0||q.total>100000000)return {error:"العرض ليس باقة ساعات مخصصة صالحة"};
 const {serviceKey,hours,validityDays}=terms.data;
 if(!await tx.pricingCategory.findFirst({where:{key:serviceKey,isActive:true},select:{id:true}}))return {error:"الخدمة غير متاحة"};
 const expiresAt=fromZonedTime(expiryFromDays(studioToday(),validityDays)+"T23:59:59.999","Africa/Cairo");
 const id="quote-"+q.id,price=q.total/100;
 await tx.hoursWallet.create({data:{id,serviceKey,customerName:q.client,customerPhone:v.customerPhone,customerEmail:v.customerEmail,totalHours:hours,remainingHours:hours,paidAmount:price,expiresAt,createdBy:actorId}});
 await tx.hoursWalletInfo.create({data:{walletId:id,quoteId:q.id,label:walletServiceLabel(serviceKey)+" – "+hours+" ساعة · "+q.reference}});
 await tx.hoursEntry.create({data:{walletId:id,kind:"purchase",hours,actorId}});
 await recordWalletSale(tx,{id,price,actorId,payment:v.payment,quoteId:q.id});
 await tx.accountAudit.create({data:{actorId,event:"wallet.quote_converted"}});
 return {ok:true,walletId:id};
}
export const walletLifecycleInput=z.discriminatedUnion("action",[
 z.object({id:recordId,action:z.literal("freeze"),reason:z.string().trim().min(3).max(500)}),
 z.object({id:recordId,action:z.literal("resume"),reason:z.string().trim().min(3).max(500)}),
 z.object({id:recordId,action:z.literal("extend"),reason:z.string().trim().min(3).max(500),expires:day}),
 z.object({id:recordId,action:z.literal("close"),reason:z.string().trim().min(3).max(500),refundCents:z.number().int().min(0).max(100000000),payment:walletPaymentInput}),
]);
export async function changeWalletInTransaction(tx:Prisma.TransactionClient,v:z.infer<typeof walletLifecycleInput>,actorId:string,now=new Date()){
 const w=await tx.hoursWallet.findUnique({where:{id:v.id},include:{info:true}});
 if(!w?.info||w.info.state==="closed")return {error:"الباقة غير متاحة"};
 const state=w.info.state;
 const future=await tx.hoursEntry.count({where:{walletId:w.id,kind:"redeem",booking:{status:"confirmed",date:{gte:new Date(formatInTimeZone(now,"Africa/Cairo","yyyy-MM-dd")+"T00:00:00Z")}}}});
 if((v.action==="freeze"||v.action==="close")&&future)return {error:"راجع وألغِ الحجوزات المؤكدة أولًا"};
 let expiresAt=w.expiresAt;
 let newState=state;
 if(v.action==="freeze"){
  if(state!=="active"||w.remainingHours<=0||w.expiresAt<=now)return {error:"الباقة ليست نشطة"};
  newState="frozen";
  await tx.hoursWalletInfo.update({where:{walletId:w.id},data:{state:newState,frozenAt:now}});
 }else if(v.action==="resume"){
  if(state!=="frozen"||!w.info.frozenAt)return {error:"الباقة ليست مجمدة"};
  const to=Date.parse(formatInTimeZone(now,"Africa/Cairo","yyyy-MM-dd")+"T00:00:00Z"),from=Date.parse(formatInTimeZone(w.info.frozenAt,"Africa/Cairo","yyyy-MM-dd")+"T00:00:00Z");
  const days=Math.max(0,Math.round((to-from)/86400000));
  if(days>3650)return {error:"راجع الإدارة لتمديد الصلاحية"};
  if(days)expiresAt=fromZonedTime(expiryFromDays(formatInTimeZone(w.expiresAt,"Africa/Cairo","yyyy-MM-dd"),days)+"T23:59:59.999","Africa/Cairo");
  newState="active";
  await tx.hoursWallet.update({where:{id:w.id},data:{expiresAt}});
  await tx.hoursWalletInfo.update({where:{walletId:w.id},data:{state:newState,frozenAt:null}});
 }else if(v.action==="extend"){
  if(state!=="active")return {error:"أعد تفعيل الباقة قبل تمديدها"};
  expiresAt=fromZonedTime(v.expires+"T23:59:59.999","Africa/Cairo");
  if(expiresAt<=w.expiresAt||expiresAt<=now)return {error:"تاريخ الصلاحية الجديد يجب أن يكون لاحقًا"};
  await tx.hoursWallet.update({where:{id:w.id},data:{expiresAt}});
 }else{
  const p=await tx.walletPayment.groupBy({by:["kind"],where:{walletId:w.id},_sum:{amountCents:true}});
  const net=(p.find(x=>x.kind==="payment")?._sum.amountCents??0)-(p.find(x=>x.kind==="refund")?._sum.amountCents??0);
  const maxRefund=walletRefundLimit(Math.round(w.paidAmount*100),net,w.totalHours,w.remainingHours);
  if(v.refundCents>maxRefund)return {error:"الاسترداد يتجاوز قيمة الساعات غير المستهلكة"};
  if(v.refundCents)await tx.walletPayment.create({data:{id:"refund-"+w.id,walletId:w.id,kind:"refund",amountCents:v.refundCents,...v.payment,actorId,reason:v.reason}});
  newState="closed";
  await tx.hoursWalletInfo.update({where:{walletId:w.id},data:{state:newState,frozenAt:null}});
 }
 await tx.walletEvent.create({data:{walletId:w.id,event:v.action,actorId,details:{reason:v.reason,before:state,after:newState,oldExpiry:w.expiresAt.toISOString(),newExpiry:expiresAt.toISOString(),...(v.action==="close"?{refundCents:v.refundCents}:{})}}});
 return {ok:true};
}
