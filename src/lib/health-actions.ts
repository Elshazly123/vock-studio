"use server";
import {prisma} from "./prisma";
import {getCurrentUser} from "./session";
import {explainIncident} from "./incident-policy";
import {readWalletAudit} from "./wallet-audit-core";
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
  prisma.$queryRaw<{bad:number}[]>`SELECT count(*)::int bad FROM (SELECT w.id,w."remainingHours",coalesce(sum(CASE e.kind WHEN 'purchase' THEN e.hours WHEN 'redeem' THEN -e.hours WHEN 'restore' THEN e.hours WHEN 'adjust_debit' THEN -e.hours WHEN 'adjust_credit' THEN e.hours ELSE 0 END),0) balance FROM public."HoursWallet" w LEFT JOIN public."HoursEntry" e ON e."walletId"=w.id GROUP BY w.id) x WHERE x."remainingHours"<>x.balance`,
  prisma.$queryRaw<{bad:number}[]>`SELECT count(*)::int bad FROM public."HoursWallet" w LEFT JOIN LATERAL (SELECT count(*) FILTER(WHERE kind='payment') n,coalesce(sum("amountCents") FILTER(WHERE kind='payment'),0) paid,coalesce(sum("amountCents") FILTER(WHERE kind='refund'),0) refunded FROM public."WalletPayment" WHERE "walletId"=w.id) p ON true WHERE p.n<>1 OR p.paid<>round(w."paidAmount"*100) OR p.refunded>p.paid`,
  prisma.$queryRaw<{bad:number}[]>`SELECT count(*)::int bad FROM public."HoursWalletInfo" i JOIN public."HoursWallet" w ON w.id=i."walletId" LEFT JOIN public."Quotation" q ON q.id=i."quoteId" LEFT JOIN public."StudioQuote" s ON s.quote=i."quoteId" WHERE i."quoteId" IS NOT NULL AND (q.id IS NULL OR q.status<>'accepted' OR q."walletServiceKey" IS DISTINCT FROM w."serviceKey" OR q."walletHours" IS DISTINCT FROM w."totalHours" OR q.total<>round(w."paidAmount"*100) OR s.quote IS NOT NULL)`,
  prisma.$queryRaw<{bad:number}[]>`SELECT count(*)::int bad FROM public."HoursEntry" e JOIN public."Booking" b ON b.id=e."bookingId" JOIN public."PricingCategory" c ON c.id=b."categoryId" JOIN public."HoursWallet" w ON w.id=e."walletId" LEFT JOIN public."HoursWalletInfo" i ON i."walletId"=w.id WHERE e.kind='redeem' AND (c.key<>w."serviceKey" OR b.price<>0 OR i."walletId" IS NULL)`,
  readWalletAudit(prisma).then(rows=>rows.reduce((n,r)=>n+r.count,0)),
  prisma.studioIncident.findMany({where:{lastSeen:{gte:new Date(Date.now()-7*86400000)}},orderBy:{lastSeen:"desc"},take:100}),
  prisma.$queryRaw<{ok:number}[]>`SELECT 1 AS ok`
 ]);
 const checks=[
 ["capacity","حماية المواعيد المؤكدة","اختلاف بين الميعاد المحجوز والحماية داخل قاعدة البيانات"],
 ["pending","الطلبات قبل التأكيد","طلب معلق بيقفل ميعاد رغم عدم تأكيده"],
 ["wallet","رصيد الساعات","رصيد ساعات أقل من صفر"],
 ["review","مراجعة التحويلات","طلب مستني المراجعة لأكتر من ساعتين"],
 ["payments","سجل التحصيل والاسترداد","المبالغ المستردة أكبر من المدفوعات المسجلة"],
 ["quotes","ربط عروض الأسعار","حجز مرتبط بعرض سعر وقيمته أو حالته مختلفة"],
 ["wallet-ledger","مطابقة سجل الساعات","فرق بين الرصيد وسجل الحركات"],
 ["wallet-money","مطابقة مدفوعات الباقات","بيع أو استرداد غير متطابق مع سجل الدفع"],
 ["wallet-quotes","مطابقة كوتيشن الباقات","عرض مرتبط بمبلغ أو ساعات أو خدمة مختلفة، أو محول مرتين"],
 ["wallet-service","مطابقة خدمة جلسة الرصيد","حجز رصيد على خدمة مختلفة أو بقيمة نقدية"],
 ["wallet-integrity","فحص سلامة الباقات التفصيلي","عدد حالات عدم التطابق في الباقات (راجع تقرير رقابة الباقات)"]
 ];
 const status=checks.map(([id,title,detail],i)=>{
  const r=results[i];
  if(r.status==="rejected")return {id,title,detail:"تعذر الفحص: "+explainIncident(safeFailureCode(r.reason))[0],count:null,state:"unknown"};
  const v=r.value;const count=typeof v==="number"?v:Array.isArray(v)&&"bad" in (v[0]??{})?Number((v[0] as {bad:number}).bad):0;
  return {id,title,detail,count,state:count===0?"ok":id==="review"?"warning":"error"};
 });
 const log=results[11];
 return {at:new Date().toISOString(),elapsed:Date.now()-start,db:results[12].status==="fulfilled",checks:status,
  logAvailable:log.status==="fulfilled",
  incidents:log.status==="fulfilled"?log.value.map(row=>({...row,hour:row.hour.toISOString(),lastSeen:row.lastSeen.toISOString(),explanation:explainIncident(row.code)})):[]};
}

