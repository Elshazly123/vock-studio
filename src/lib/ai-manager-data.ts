import {prisma} from "./prisma";
import {formatInTimeZone,fromZonedTime} from "date-fns-tz";
import {managerScope,type ManagerActor,type ManagerSnapshot} from "./ai-manager-policy";
import {summarizeIncidents} from "./incident-policy";
import {whatsappConfig} from "./whatsapp-config";

const msDay=86400000;
const zone="Africa/Cairo";
export async function readManagerSnapshot(actor:ManagerActor,now=new Date()):Promise<ManagerSnapshot>{
 const scope=managerScope(actor);if(!scope.operations)throw Error("Forbidden");
 const day=formatInTimeZone(now,zone,"yyyy-MM-dd"),month=day.slice(0,7),time=formatInTimeZone(now,zone,"HH:mm");
 // Booking.date is a date encoded at UTC midnight; createdAt and payment/incident times are timestamps.
 const today=new Date(day+"T00:00:00.000Z"),nextSeven=new Date(today.getTime()+7*msDay),past90=new Date(today.getTime()-90*msDay);
 const monthStart=new Date(month+"-01T00:00:00.000Z"),monthEnd=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth()+1,1));
 const monthInstant=fromZonedTime(month+"-01T00:00:00",zone);
 const recent=new Date(now.getTime()-30*msDay),previous=new Date(now.getTime()-60*msDay);
 const expiresSoon=new Date(now.getTime()+7*msDay),twoHours=new Date(now.getTime()-7200000);
 return prisma.$transaction(async tx=>{
  // Query aggregates only. No names, numbers, URLs, notes, IDs or raw customer rows leave the database.
  const [b]=await tx.$queryRaw<{todayConfirmed:number;nextSevenConfirmed:number;nextSevenHours:number;monthConfirmed:number;monthHours:number;pendingReview:number;activeDeposits:number;recentRequests:number;previousRequests:number}[]>`
   SELECT
    count(*) FILTER(WHERE status='confirmed' AND date=${today})::int "todayConfirmed",
    count(*) FILTER(WHERE status='confirmed' AND date>=${today} AND date<${nextSeven})::int "nextSevenConfirmed",
    coalesce(sum("tierHours") FILTER(WHERE status='confirmed' AND date>=${today} AND date<${nextSeven}),0)::int "nextSevenHours",
    count(*) FILTER(WHERE status='confirmed' AND date>=${monthStart} AND date<${monthEnd})::int "monthConfirmed",
    coalesce(sum("tierHours") FILTER(WHERE status='confirmed' AND date>=${monthStart} AND date<${monthEnd}),0)::int "monthHours",
    count(*) FILTER(WHERE status='pending_verification')::int "pendingReview",
    count(*) FILTER(WHERE status='pending_deposit' AND "createdAt">${twoHours} AND (date>${today} OR(date=${today} AND "startTime">${time})))::int "activeDeposits",
    count(*) FILTER(WHERE "createdAt">=${recent} AND "createdAt"<${now})::int "recentRequests",
    count(*) FILTER(WHERE "createdAt">=${previous} AND "createdAt"<${recent})::int "previousRequests"
   FROM public."Booking" WHERE "archivedAt" IS NULL AND status<>'cancelled'`;
  const [work]=await tx.$queryRaw<{dueEdits:number;dueFollowups:number;rebookCandidates:number}[]>`
   SELECT
   (SELECT count(*)::int FROM public."StudioEdit" e JOIN public."Booking" b ON b.id=e.booking WHERE b.status='confirmed' AND b."archivedAt" IS NULL AND e.stage<>'delivered' AND e.due ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND e.due<=${day}) "dueEdits",
   (SELECT count(*)::int FROM public."StudioLead" l WHERE l.follow ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND l.follow<=${day}) "dueFollowups",
   (SELECT count(DISTINCT b."customerPhone")::int FROM public."Booking" b WHERE b.status='confirmed' AND b."archivedAt" IS NULL AND b.date>=${past90} AND b.date<${today} AND b."customerPhone"<>'' AND NOT EXISTS(SELECT 1 FROM public."Booking" f WHERE f."customerPhone"=b."customerPhone" AND f.status='confirmed' AND f."archivedAt" IS NULL AND f.date>=${today})) "rebookCandidates"`;
  const out:ManagerSnapshot={asOf:now.toISOString(),day,month,operations:{...b,...work}};
  if(scope.quotations){
   const [q]=await tx.$queryRaw<{open:number;expiring:number;acceptedMonth:number}[]>`
    SELECT count(*) FILTER(WHERE status IN ('sent','viewed') AND "expiresAt">=${now})::int "open",
    count(*) FILTER(WHERE status IN ('sent','viewed') AND "expiresAt">=${now} AND "expiresAt"<${expiresSoon})::int "expiring",
    count(*) FILTER(WHERE status='accepted' AND "acceptedAt">=${monthInstant} AND "acceptedAt"<${now})::int "acceptedMonth"
    FROM public."Quotation" WHERE "archivedAt" IS NULL`;
   out.quotations=q;
  }
  if(scope.owner){
   const [finance]=await tx.$queryRaw<{monthCashBookingCents:number;recordedNetCents:number;outstandingCents:number}[]>`
    SELECT coalesce(sum(round(b.price*100)),0)::float8 "monthCashBookingCents",
    coalesce(sum(p.net),0)::float8 "recordedNetCents",
    coalesce(sum(greatest(0,round(b.price*100)-p.net)),0)::float8 "outstandingCents"
    FROM public."Booking" b LEFT JOIN LATERAL(SELECT coalesce(sum(CASE WHEN kind='payment' THEN "amountCents" WHEN kind='refund' THEN -"amountCents" ELSE 0 END),0) net FROM public."BookingPayment" p WHERE p."bookingId"=b.id) p ON true
    WHERE b.status='confirmed' AND b."archivedAt" IS NULL AND b.date>=${monthStart} AND b.date<${monthEnd}
      AND NOT EXISTS(SELECT 1 FROM public."HoursEntry" h WHERE h."bookingId"=b.id AND h.kind='redeem')`;
   const incidents=await tx.studioIncident.findMany({where:{lastSeen:{gte:new Date(now.getTime()-msDay)}},select:{operation:true,code:true,hits:true}});
   const summary=summarizeIncidents(incidents);
   const control=await tx.whatsAppControl.findUnique({where:{id:"main"},select:{paused:true,automatic:true,monthlyLimitMicros:true}});
   const [wa]=await tx.$queryRaw<{failedConfirmations:number;uncertainConfirmations:number;estimatedMicros:number}[]>`
    SELECT count(*) FILTER(WHERE kind='booking_confirmed' AND status IN ('failed','rejected'))::int "failedConfirmations",
    count(*) FILTER(WHERE kind='booking_confirmed' AND status IN ('reserved','unknown'))::int "uncertainConfirmations",
    coalesce(sum("estimatedMicros"),0)::float8 "estimatedMicros" FROM public."WhatsAppMessage" WHERE month=${month}`;
   const reviewJobs=await tx.whatsAppJob.count({where:{state:"review"}});
   const config=whatsappConfig();
   const [conversion]=await tx.$queryRaw<{visits:number;confirmedVisits:number}[]>`
    SELECT count(*)::int visits,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM public."ConversionBooking" c JOIN public."Booking" b ON b.id=c."bookingId" WHERE c."visitId"=v.id AND b.status='confirmed' AND b."archivedAt" IS NULL))::int "confirmedVisits"
    FROM public."ConversionVisit" v WHERE v."createdAt">=${monthInstant} AND v."createdAt"<${now}`;
   out.owner={finance,system:{incidentHits:summary.hits,criticalHits:summary.critical,errorHits:summary.errors,warningHits:summary.warnings,
    confirmedAutomatic:!!control&&!control.paused&&control.automatic&&config.mode==="live"&&config.automatic,...wa,reviewJobs,limitMicros:control?.monthlyLimitMicros??2000000},conversion};
  }
  return out;
 },{isolationLevel:"RepeatableRead",maxWait:5000,timeout:12000});
}
