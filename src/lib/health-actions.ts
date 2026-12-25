"use server";
import {prisma} from "./prisma";
import {getCurrentUser} from "./session";
import {explainIncident,safeLabels,incidentDomain,incidentSeverity,incidentHour,summarizeIncidents} from "./incident-policy";
import {accountEmailConfig} from "./account-email";
import {whatsappConfig} from "./whatsapp-config";
import {storageReady} from "./portfolio-blob";
import {readWalletAudit} from "./wallet-audit-core";
import {safeFailureCode} from "./observability";
export async function loadStudioHealth(){
 if(!(await getCurrentUser())?.isOwner)throw Error("Forbidden");
 const start=Date.now();
 const from24h=incidentHour(new Date(start-24*3600000)),from7d=incidentHour(new Date(start-7*86400000));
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
  prisma.studioIncident.findMany({where:{hour:{gte:from7d}},orderBy:[{lastSeen:"desc"},{operation:"asc"},{code:"asc"}],take:101,select:{hour:true,operation:true,code:true,hits:true,lastSeen:true}}),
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
 // Bounded group cardinality (allowlisted operation and code). Aggregate actual
 // hits instead of counting hourly rows or just the 100 visible rows.
 const [daily,weekly,delivery,stale]=await Promise.allSettled([
  prisma.studioIncident.groupBy({by:["operation","code"],where:{hour:{gte:from24h}},_sum:{hits:true}}),
  prisma.studioIncident.groupBy({by:["operation","code"],where:{hour:{gte:from7d}},_sum:{hits:true}}),
  prisma.whatsAppMessage.groupBy({by:["status"],where:{updatedAt:{gte:from7d}},_count:{_all:true}}),
  prisma.whatsAppMessage.count({where:{status:"reserved",updatedAt:{lt:new Date(start-15*60000)}}})
 ]);
 const summary=(r:typeof daily|typeof weekly)=>r.status==="fulfilled"?
  summarizeIncidents(r.value.map(x=>({operation:x.operation,code:x.code,hits:x._sum.hits??0}))):null;
 const whatsapp=whatsappConfig();
 const deliveryCounts=delivery.status==="fulfilled"?{
  failed:delivery.value.filter(x=>["rejected","failed"].includes(x.status)).reduce((sum,x)=>sum+x._count._all,0),
  uncertain:delivery.value.filter(x=>x.status==="unknown").reduce((sum,x)=>sum+x._count._all,0),
 }:null;
 const emailMode=process.env.ACCOUNT_EMAIL_MODE;
 const emailReady=!!accountEmailConfig(emailMode==="test"?process.env.ACCOUNT_EMAIL_TEST_RECIPIENT??"":"monitoring@example.invalid");
 return {at:new Date().toISOString(),elapsed:Date.now()-start,db:results[12].status==="fulfilled",checks:status,
  logAvailable:log.status==="fulfilled",limited:log.status==="fulfilled"&&log.value.length>100,
  summary24h:summary(daily),summary7d:summary(weekly),
  from24h:from24h.toISOString(),from7d:from7d.toISOString(),
  integrations:{
   whatsapp:{mode:whatsapp.mode,automatic:whatsapp.automatic&&whatsapp.mode==="live",failed:deliveryCounts?.failed??null,uncertain:deliveryCounts?.uncertain??null,stale:stale.status==="fulfilled"?stale.value:null},
   email:{mode:emailReady?emailMode==="test"?"test":"live":"off"},
   storage:{configured:storageReady()},
  },
  incidents:log.status==="fulfilled"?log.value.slice(0,100).map(row=>{
   const label=safeLabels(row.operation,row.code);return {...label,hour:row.hour.toISOString(),lastSeen:row.lastSeen.toISOString(),hits:row.hits,
    domain:incidentDomain(label.operation,label.code),severity:incidentSeverity(label.operation,label.code),explanation:explainIncident(label.code)};
  }):[]};
}

