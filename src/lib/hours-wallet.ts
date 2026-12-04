import type { Prisma } from "@prisma/client";
import { fromZonedTime } from "date-fns-tz";
export async function consumeHours(tx:Prisma.TransactionClient,walletId:string,bookingId:string,hours:number,date:Date,startTime:string,actorId:string){
 const when=fromZonedTime(date.toISOString().slice(0,10)+"T"+startTime+":00","Africa/Cairo");
 const ends=new Date(when.getTime()+hours*3600000);
 const changed=await tx.hoursWallet.updateMany({where:{id:walletId,remainingHours:{gte:hours},expiresAt:{gte:ends}},data:{remainingHours:{decrement:hours}}});
 if(changed.count!==1)throw new Error("الرصيد غير كافٍ أو الباقة منتهية");
 await tx.hoursEntry.create({data:{walletId,bookingId,kind:"redeem",hours,actorId}});
}
export async function restoreHours(tx:Prisma.TransactionClient,booking:{id:string;date:Date;startTime:string},actorId:string,now=new Date()){
 const entry=await tx.hoursEntry.findFirst({where:{bookingId:booking.id,kind:"redeem"}});
 if(!entry)return false;
 const when=fromZonedTime(booking.date.toISOString().slice(0,10)+"T"+booking.startTime+":00","Africa/Cairo");
 if(when.getTime()-now.getTime()<86400000)return false;
 if(await tx.hoursEntry.findFirst({where:{bookingId:booking.id,kind:"restore"}}))return false;
 await tx.hoursWallet.update({where:{id:entry.walletId},data:{remainingHours:{increment:entry.hours}}});
 await tx.hoursEntry.create({data:{walletId:entry.walletId,bookingId:booking.id,kind:"restore",hours:entry.hours,actorId}});
 return true;
}
