import type { Prisma } from "@prisma/client";
import {currentCancellationHours,withinCancellationPolicy} from "./cancellation-policy";
import { fromZonedTime } from "date-fns-tz";
import { z } from "zod";
import { recordId,day,time,isFutureBookingSlot,bookingConflict,dateRange } from "./booking-rules";

export const hoursRedemptionInput=z.object({walletId:recordId,setId:recordId,date:day,startTime:time,hours:z.number().int().min(1).max(12)});
export async function redeemHoursInTransaction(tx:Prisma.TransactionClient,v:z.infer<typeof hoursRedemptionInput>,actorId:string){
 if(!isFutureBookingSlot(v.date,v.startTime))return {error:"اختار موعدًا مستقبليًا"};
 const wallet=await tx.hoursWallet.findUnique({where:{id:v.walletId},include:{info:true}});
 const cat=wallet?await tx.pricingCategory.findFirst({where:{key:wallet.serviceKey,isActive:true},select:{id:true}}):null;
 if(!wallet||!cat||!await tx.set.findFirst({where:{id:v.setId,isActive:true},select:{id:true}}))return {error:"الرصيد أو اللوكيشن غير متاح"};
 if(wallet.info&&wallet.info.state!=="active")return {error:"الباقة مجمدة أو مغلقة"};
 if(wallet.remainingHours<v.hours)return {error:"عدد الساعات أكبر من الرصيد المتبقي"};
 const date=dateRange(v.date).gte;
 const ends=new Date(fromZonedTime(v.date+"T"+v.startTime+":00","Africa/Cairo").getTime()+v.hours*3600000);
 if(ends>wallet.expiresAt)return {error:"موعد الجلسة يتجاوز صلاحية الباقة"};
 const conflict=await bookingConflict(tx,v.setId,v.date,v.startTime,v.hours);if(conflict)return {error:conflict};
 const booking=await tx.booking.create({data:{setId:v.setId,categoryId:cat.id,tierHours:v.hours,customerName:wallet.customerName,customerPhone:wallet.customerPhone,customerEmail:wallet.customerEmail,date,startTime:v.startTime,price:0,depositAmount:0,cancellationHours:await currentCancellationHours(tx),status:"confirmed",notes:"جلسة من رصيد ساعات مدفوع"},select:{id:true}});
 await consumeHours(tx,wallet.id,booking.id,v.hours,date,v.startTime,actorId);
 await tx.bookingAudit.create({data:{bookingId:booking.id,actorId,event:"booking.hours_redeemed"}});
 return {ok:true,bookingId:booking.id};
}

export async function consumeHours(tx:Prisma.TransactionClient,walletId:string,bookingId:string,hours:number,date:Date,startTime:string,actorId:string){
 const when=fromZonedTime(date.toISOString().slice(0,10)+"T"+startTime+":00","Africa/Cairo");
 const ends=new Date(when.getTime()+hours*3600000);
 const changed=await tx.hoursWallet.updateMany({where:{id:walletId,remainingHours:{gte:hours},expiresAt:{gte:ends},OR:[{info:{is:null}},{info:{is:{state:"active"}}}]},data:{remainingHours:{decrement:hours}}});
 if(changed.count!==1)throw new Error("الرصيد غير كافٍ أو الباقة منتهية");
 await tx.hoursEntry.create({data:{walletId,bookingId,kind:"redeem",hours,actorId}});
}
export function canRestoreHours(total:number,remaining:number,hours:number){
 return [total,remaining,hours].every(Number.isSafeInteger)&&total>=0&&remaining>=0&&hours>0&&remaining<=total&&hours<=total-remaining;
}
export async function restoreHours(tx:Prisma.TransactionClient,booking:{id:string;date:Date;startTime:string},actorId:string,now=new Date(),cutoffHours=24,mode:"auto"|"restore"|"retain"="auto"){
 const entry=await tx.hoursEntry.findFirst({where:{bookingId:booking.id,kind:"redeem"}});
 if(!entry||mode==="retain")return false;
 const when=fromZonedTime(booking.date.toISOString().slice(0,10)+"T"+booking.startTime+":00","Africa/Cairo");
 if(mode==="auto"&&!withinCancellationPolicy(when,now,cutoffHours))return false;
 if(await tx.hoursEntry.findFirst({where:{bookingId:booking.id,kind:"restore"}}))return false;
 const current=await tx.booking.findUniqueOrThrow({where:{id:booking.id},select:{tierHours:true}});
 const wallet=await tx.hoursWallet.findUniqueOrThrow({where:{id:entry.walletId},select:{totalHours:true,remainingHours:true,info:{select:{state:true}}}});
 if(wallet.info?.state==="closed")return false;
 if(!canRestoreHours(wallet.totalHours,wallet.remainingHours,current.tierHours))throw new Error("استرجاع الساعات يتجاوز إجمالي الباقة؛ راجع سجل الرصيد");
 const changed=await tx.hoursWallet.updateMany({where:{id:entry.walletId,totalHours:wallet.totalHours,remainingHours:wallet.remainingHours},data:{remainingHours:{increment:current.tierHours}}});
 if(changed.count!==1)throw new Error("الرصيد اتغير؛ أعد المحاولة");
 await tx.hoursEntry.create({data:{walletId:entry.walletId,bookingId:booking.id,kind:"restore",hours:current.tierHours,actorId}});
 return true;
}

