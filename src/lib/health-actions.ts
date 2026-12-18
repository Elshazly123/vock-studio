"use server";
import {prisma} from "./prisma";
import {getCurrentUser} from "./session";
import {explainIncident} from "./incident-policy";
import {safeFailureCode} from "./observability";
export async function loadStudioHealth(){
 if(!(await getCurrentUser())?.isOwner)throw Error("Forbidden");
 const start=Date.now();
 const results=await Promise.allSettled([
  prisma.$queryRaw<{bad:number}[]>`SELECT count(*)::int bad FROM public."Booking" b LEFT JOIN public."BookingCapacityGuard" g ON g."bookingId"=b.id
    WHERE b.status='confirmed' AND b.date>=CURRENT_DATE-2 AND (g."bookingId" IS NULL OR
    g.slot<>tsrange(b.date::date+b."startTime"::time,b.date::date+b."startTime"::time+make_interval(hours=>b."tierHours"+1),'[)'))`,
  prisma.$queryRaw<{bad:number}[]>`SELECT count(*)::int bad FROM public."BookingCapacityGuard" g JOIN public."Booking" b ON b.id=g."bookingId" WHERE b.status<>'confirmed'`,
  prisma.hoursWallet.count({where:{remainingHours:{lt:0}}}),
  prisma.booking.count({where:{status:"pending_verification",createdAt:{lt:new Date(Date.now()-2*3600000)}}}),
  prisma.$queryRaw<{bad:number}[]>`SELECT count(*)::int bad FROM (SELECT "bookingId" FROM public."BookingPayment" GROUP BY "bookingId" HAVING sum(CASE WHEN kind='payment' THEN "amountCents" WHEN kind='refund' THEN -"amountCents" ELSE 0 END)<0) x`,
  prisma.$queryRaw<{bad:number}[]>`SELECT count(*)::int bad FROM public."StudioQuote" l LEFT JOIN public."Quotation" q ON q.id=l.quote LEFT JOIN public."Booking" b ON b.id=l.booking WHERE q.id IS NULL OR b.id IS NULL OR q.status<>'accepted' OR q.total<>round(b.price*100) OR q.deposit<>round(b."depositAmount"*100)`,
  prisma.studioIncident.findMany({where:{lastSeen:{gte:new Date(Date.now()-7*86400000)}},orderBy:{lastSeen:"desc"},take:100}),
  prisma.$queryRaw<{ok:number}[]>`SELECT 1 AS ok`
 ]);
 const checks=[
 ["capacity","حماية المواعيد المؤكدة","اختلاف بين الميعاد المحجوز والحماية داخل قاعدة البيانات"],
 ["pending","الطلبات قبل التأكيد","طلب معلق بيقفل ميعاد رغم عدم تأكيده"],
 ["wallet","رصيد الساعات","رصيد ساعات أقل من صفر"],
 ["review","مراجعة التحويلات","طلب مستني المراجعة لأكتر من ساعتين"],
 ["payments","سجل التحصيل والاسترداد","المبالغ المستردة أكبر من المدفوعات المسجلة"],
 ["quotes","ربط عروض الأسعار","حجز مرتبط بعرض سعر وقيمته أو حالته مختلفة"]
 ];
 const status=checks.map(([id,title,detail],i)=>{
  const r=results[i];
  if(r.status==="rejected")return {id,title,detail:"تعذر الفحص: "+explainIncident(safeFailureCode(r.reason))[0],count:null,state:"unknown"};
  const v=r.value;const count=typeof v==="number"?v:Array.isArray(v)&&"bad" in (v[0]??{})?Number((v[0] as {bad:number}).bad):0;
  return {id,title,detail,count,state:count===0?"ok":id==="review"?"warning":"error"};
 });
 const log=results[6];
 return {at:new Date().toISOString(),elapsed:Date.now()-start,db:results[7].status==="fulfilled",checks:status,
  logAvailable:log.status==="fulfilled",
  incidents:log.status==="fulfilled"?log.value.map(row=>({...row,hour:row.hour.toISOString(),lastSeen:row.lastSeen.toISOString(),explanation:explainIncident(row.code)})):[]};
}
