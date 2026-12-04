import type {Prisma} from "@prisma/client";
import {z} from "zod";
import {recordId} from "./booking-rules";
export const moneyCents=z.number().int().min(0).max(100000000);
export function repricedAmount(tierPrice:number,originalDiscount:number){
 const base=Math.round(tierPrice*100),discount=Math.min(base,Math.max(0,Math.round(originalDiscount*100)));
 if(!Number.isSafeInteger(base)||base<0||base>100000000||!Number.isFinite(discount))throw Error("Invalid price");
 return {priceCents:base-discount,discountCents:discount};
}
export function settlementBalance(priceCents:number,netCents:number){
 if(!Number.isSafeInteger(priceCents)||priceCents<0||!Number.isSafeInteger(netCents)||netCents<0)throw Error("Invalid financial ledger");
 return {dueCents:Math.max(0,priceCents-netCents),overpaidCents:Math.max(0,netCents-priceCents)};
}
export async function paymentTotals(tx:Prisma.TransactionClient,id:string){
 const rows=await tx.bookingPayment.groupBy({by:["kind"],where:{bookingId:id},_sum:{amountCents:true}});
 const received=rows.find(r=>r.kind==="payment")?._sum.amountCents??0,refunded=rows.find(r=>r.kind==="refund")?._sum.amountCents??0;
 return {received,refunded,net:received-refunded};
}
export const paymentInput=z.object({id:recordId,key:z.string().uuid(),version:z.string().datetime(),kind:z.enum(["payment","refund"]),amountCents:moneyCents.refine(n=>n>0),method:z.enum(["cash","transfer","other"]),reason:z.string().trim().min(2).max(500),verified:z.literal(true)});
export async function recordPaymentInTransaction(tx:Prisma.TransactionClient,v:z.infer<typeof paymentInput>,actor:{id:string;isOwner:boolean}):Promise<{ok:true}|{error:string}>{
 if(!actor.isOwner)return {error:"تسجيل التحصيل والرد متاح لصاحب الحساب فقط"};
 const existing=await tx.bookingPayment.findUnique({where:{id:v.key}});
 if(existing)return existing.bookingId===v.id&&existing.kind===v.kind&&existing.amountCents===v.amountCents&&existing.method===v.method&&existing.reason===v.reason&&existing.actorId===actor.id?{ok:true}:{error:"عملية مكررة ببيانات مختلفة"};
 const b=await tx.booking.findUnique({where:{id:v.id},select:{id:true,status:true,price:true,updatedAt:true}});
 if(!b)return {error:"الحجز غير موجود"};
 if(b.updatedAt.toISOString()!==v.version)return {error:"الحجز اتعدل. افتحه من جديد"};
 if(await tx.hoursEntry.findFirst({where:{bookingId:b.id,kind:"redeem"},select:{id:true}}))return {error:"حجز الرصيد لا يتحصل منه مبلغ مرة أخرى"};
 const t=await paymentTotals(tx,b.id);
 const balance=settlementBalance(Math.round(b.price*100),t.net);
 if(v.kind==="payment"&&(b.status!=="confirmed"||v.amountCents>balance.dueCents))return {error:"لا يمكن تسجيل تحصيل أكبر من المستحق أو لحجز غير مؤكد"};
 if(v.kind==="refund"&&v.amountCents>t.net)return {error:"المبلغ المرتجع أكبر من المدفوعات المسجلة"};
 await tx.bookingPayment.create({data:{id:v.key,bookingId:b.id,kind:v.kind,amountCents:v.amountCents,actorId:actor.id,method:v.method,reason:v.reason}});
 await tx.booking.update({where:{id:b.id},data:{updatedAt:new Date(Math.max(Date.now(),b.updatedAt.getTime()+1))}});
 await tx.bookingAudit.create({data:{bookingId:b.id,actorId:actor.id,event:v.kind==="payment"?"booking.payment_recorded":"booking.refund_recorded",previousStatus:b.status,details:{amountCents:v.amountCents,method:v.method,reason:v.reason,paymentId:v.key}}});
 return {ok:true};
}
