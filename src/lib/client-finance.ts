import type {Prisma} from "@prisma/client";
import {netCents,balanceCents} from "./admin-insights";
export function clientBookingAmounts(status:string,archivedAt:Date|null,price:number,entries:{kind:string;amountCents:number}[]){
 const net=netCents(entries),active=status==="confirmed"&&!archivedAt;
 return {paid:net/100,due:active?balanceCents(price,net)/100:0,overpaid:active?Math.max(0,net-Math.round(price*100))/100:0};
}
export async function readClientFinancialSummary(tx:Prisma.TransactionClient,phone:string){
 const [s]=await tx.$queryRaw<{total:number;net:number;due:number;overpaid:number;confirmed:number;hours:number;cancelledNet:number;pendingNet:number;confirmedNet:number;walletSold:number;walletNet:number}[]>`
 WITH b AS (
 SELECT b.status,b."archivedAt",b.price,b."tierHours",coalesce(p.net,0) net,b.status='confirmed' AND b."archivedAt" IS NULL active
 FROM public."Booking" b LEFT JOIN LATERAL(SELECT sum(CASE WHEN kind='payment' THEN "amountCents" WHEN kind='refund' THEN -"amountCents" ELSE 0 END) net FROM public."BookingPayment" WHERE "bookingId"=b.id) p ON true
 WHERE b."customerPhone"=${phone}
 ), w AS (
 SELECT coalesce(sum(w."paidAmount"),0)::float8 sold,coalesce(sum(p.net),0)::float8/100 net
 FROM public."HoursWallet" w LEFT JOIN LATERAL(SELECT sum(CASE WHEN kind='payment' THEN "amountCents" WHEN kind='refund' THEN -"amountCents" ELSE 0 END) net FROM public."WalletPayment" WHERE "walletId"=w.id) p ON true
 WHERE w."customerPhone"=${phone}
 ), a AS (
 SELECT coalesce(sum(price) FILTER(WHERE active),0)::float8 total,
 coalesce(sum(net),0)::float8/100 net,
 coalesce(sum(greatest(0,round(price*100)-net)) FILTER(WHERE active),0)::float8/100 due,
 coalesce(sum(greatest(0,net-round(price*100))) FILTER(WHERE active),0)::float8/100 overpaid,
 count(*) FILTER(WHERE active)::int confirmed,coalesce(sum("tierHours") FILTER(WHERE active),0)::int hours,
 coalesce(sum(net) FILTER(WHERE status='cancelled' OR "archivedAt" IS NOT NULL),0)::float8/100 "cancelledNet",
 coalesce(sum(net) FILTER(WHERE status<>'cancelled' AND "archivedAt" IS NULL AND NOT active),0)::float8/100 "pendingNet",
 coalesce(sum(net) FILTER(WHERE active),0)::float8/100 "confirmedNet"
 FROM b
 )
 SELECT a.total+w.sold total,a.net+w.net net,a.due,a.overpaid,a.confirmed,a.hours,a."cancelledNet",a."pendingNet",a."confirmedNet",w.sold "walletSold",w.net "walletNet" FROM a CROSS JOIN w`;
 return s;
}
