import type {Prisma} from "@prisma/client";
import {z} from "zod";
import {fromZonedTime} from "date-fns-tz";
import {recordId,day,time,dateRange,bookingConflict,isFutureBookingSlot} from "./booking-rules";
import {restoreHours} from "./hours-wallet";
import {moneyCents,repricedAmount,paymentTotals,settlementBalance} from "./booking-finance";
import {withinCancellationPolicy} from "./cancellation-policy";
const version=z.string().datetime();
export const editBookingInput=z.object({id:recordId,version,setId:recordId,date:day,startTime:time,hours:z.number().int().min(1).max(24),reason:z.string().trim().min(2).max(500),override:z.boolean().default(false),expectedPriceCents:moneyCents.optional()});
export const cancelBookingInput=z.object({id:recordId,version,reason:z.string().trim().min(2).max(500),mode:z.enum(["auto","restore","retain"])});
export type EditInput=z.infer<typeof editBookingInput>;
export type CancelInput=z.infer<typeof cancelBookingInput>;
type Actor={id:string;isOwner:boolean};
const slotStart=(date:string,time:string)=>fromZonedTime(date+"T"+time+":00","Africa/Cairo");
const isoDay=(d:Date)=>d.toISOString().slice(0,10);
export async function editBookingInTransaction(tx:Prisma.TransactionClient,v:EditInput,actor:Actor,now=new Date()):Promise<{ok:true;delta:number}|{error:string}>{
 const b=await tx.booking.findUnique({where:{id:v.id},select:{id:true,setId:true,date:true,startTime:true,tierHours:true,status:true,updatedAt:true,createdAt:true,categoryId:true,price:true,discountAmount:true,depositAmount:true,cancellationHours:true,reelCount:true}});
 if(!b||b.status==="cancelled")return {error:"الحجز غير متاح للتعديل"};
 if(b.updatedAt.toISOString()!==v.version)return {error:"الحجز اتعدل بالفعل، افتحه من جديد"};
 if(b.status==="pending_deposit"&&now.getTime()-b.createdAt.getTime()>=7200000)return {error:"انتهت مهلة الحجز، سجل حجزًا جديدًا"};
 if(!isFutureBookingSlot(v.date,v.startTime,now))return {error:"اختار موعدًا مستقبليًا"};
 if(!isFutureBookingSlot(isoDay(b.date),b.startTime,now))return {error:"الحجز بدأ أو انتهى ولا يمكن نقله"};
 if(v.override&&!actor.isOwner)return {error:"الاستثناء متاح لصاحب الحساب فقط"};
 if(!await tx.set.findFirst({where:{id:v.setId,isActive:true},select:{id:true}}))return {error:"اللوكيشن غير متاح"};
 const cutoff=b.cancellationHours;
 if(!v.override&&!withinCancellationPolicy(slotStart(isoDay(b.date),b.startTime),now,cutoff))return {error:"مهلة التعديل انتهت. صاحب الحساب يقدر يعمل استثناء"};
 const entry=await tx.hoursEntry.findFirst({where:{bookingId:b.id,kind:"redeem"},select:{walletId:true}});
 const delta=v.hours-b.tierHours;
 let financial:{price:number;discountAmount:number}|undefined;
 let settlement:{dueCents:number;overpaidCents:number}|undefined;
 if(!entry&&delta!==0&&b.reelCount){
  if(!actor.isOwner||b.status!=="confirmed")return {error:"تغيير مدة جلسة الريلز متاح لصاحب الحساب فقط"};
 }else if(!entry&&delta!==0){
  if(await tx.studioQuote.findUnique({where:{booking:b.id}}))return {error:"تغيير مدة عرض مخصص يتطلب مراجعة العرض أولاً"};
  if(!actor.isOwner||b.status!=="confirmed")return {error:"تغيير مدة الحجز النقدي المؤكد متاح لصاحب الحساب فقط"};
  const tier=await tx.pricingTier.findUnique({where:{categoryId_hours:{categoryId:b.categoryId,hours:v.hours}},select:{price:true,category:{select:{key:true,isActive:true}}}});
  if(!tier?.category.isActive||(tier.category.key==="location"&&v.hours>=20))return {error:"لا توجد باقة مناسبة للمدة الجديدة"};
  const quoted=repricedAmount(tier.price,b.discountAmount);
  if(v.expectedPriceCents!==quoted.priceCents)return {error:"السعر اتغير أو لم يتم تأكيده. راجع السعر الجديد"};
  financial={price:quoted.priceCents/100,discountAmount:quoted.discountCents/100};
  settlement=settlementBalance(quoted.priceCents,(await paymentTotals(tx,b.id)).net);
 }
 if(entry&&v.hours>12)return {error:"جلسة الرصيد حدها 12 ساعة"};
 const conflict=await bookingConflict(tx,v.setId,v.date,v.startTime,v.hours,b.id,v.date===isoDay(b.date)&&v.startTime===b.startTime&&v.hours===b.tierHours);if(conflict)return {error:conflict};
 if(entry){
  const w=await tx.hoursWallet.findUniqueOrThrow({where:{id:entry.walletId},include:{info:true}});
  if(w.info&&w.info.state!=="active")return {error:"الباقة غير نشطة"};
  if(slotStart(v.date,v.startTime).getTime()+v.hours*3600000>w.expiresAt.getTime())return {error:"الموعد الجديد يتجاوز صلاحية الباقة"};
  if(delta>w.remainingHours)return {error:"الرصيد المتبقي لا يكفي"};
  if(delta<0&&w.remainingHours-delta>w.totalHours)return {error:"راجع سجل الرصيد مع الإدارة"};
  if(delta!==0){
   await tx.hoursWallet.update({where:{id:w.id},data:{remainingHours:{decrement:delta}}});
   await tx.hoursEntry.create({data:{walletId:w.id,bookingId:b.id,kind:delta>0?"adjust_debit":"adjust_credit",hours:Math.abs(delta),actorId:actor.id}});
  }
 }
 await tx.booking.update({where:{id:b.id},data:{setId:v.setId,date:dateRange(v.date).gte,startTime:v.startTime,tierHours:v.hours,...financial,updatedAt:new Date(Math.max(Date.now(),b.updatedAt.getTime()+1))}});
 await tx.bookingAudit.create({data:{bookingId:b.id,actorId:actor.id,event:"booking.rescheduled",previousStatus:b.status,details:{reason:v.reason,override:v.override,cutoffHours:cutoff,before:{setId:b.setId,date:isoDay(b.date),time:b.startTime,hours:b.tierHours},after:{setId:v.setId,date:v.date,time:v.startTime,hours:v.hours},hoursDelta:delta,oldPrice:b.price,newPrice:financial?.price??b.price,originalDepositRequirement:b.depositAmount,...(settlement?{settlement}: {})}}});
 return {ok:true,delta};
}
export async function cancelBookingInTransaction(tx:Prisma.TransactionClient,v:CancelInput,actor:Actor,now=new Date()):Promise<{ok:true;restoredHours:number}|{error:string}>{
 if(v.mode!=="auto"&&!actor.isOwner)return {error:"الاستثناء متاح لصاحب الحساب فقط"};
 const b=await tx.booking.findUnique({where:{id:v.id},select:{id:true,date:true,startTime:true,status:true,tierHours:true,updatedAt:true,cancellationHours:true}});
 if(!b)return {error:"الحجز غير موجود"};
 if(b.status==="cancelled")return {ok:true,restoredHours:0};
 if(b.updatedAt.toISOString()!==v.version)return {error:"الحجز اتعدل بالفعل، افتحه من جديد"};
 const cutoff=b.cancellationHours;
 const refundEligible=withinCancellationPolicy(slotStart(isoDay(b.date),b.startTime),now,cutoff);
 const restored=await restoreHours(tx,b,actor.id,now,cutoff,v.mode);
 await tx.booking.update({where:{id:b.id},data:{status:"cancelled",updatedAt:new Date(Math.max(Date.now(),b.updatedAt.getTime()+1))}});
 await tx.bookingAudit.create({data:{bookingId:b.id,actorId:actor.id,event:"booking.cancelled",previousStatus:b.status,details:{reason:v.reason,mode:v.mode,cutoffHours:cutoff,refundEligible,restoredHours:restored?b.tierHours:0}}});
 return {ok:true,restoredHours:restored?b.tierHours:0};
}


