import {prisma} from "./prisma";
import {whatsappConfig} from "./whatsapp-config";
import {formatInTimeZone,fromZonedTime} from "date-fns-tz";
import type {Language,ManagerTopic} from "./ai-assistant-policy";
import type {Control} from "./ai-foundation-policy";
import {buildGoalViews,goalDefinitions} from "./bulbul-core-policy";
import {makeManagerReport,reportScopes,loadScopedManagerData,type ManagerState,type ManagerData,type ManagerModule} from "./studio-manager-policy";
const zone="Africa/Cairo",dayMs=86400000;
export function managerPeriods(now:Date){
 const day=formatInTimeZone(now,zone,"yyyy-MM-dd");
 const today=new Date(day+"T00:00:00.000Z");
 const month=new Date(day.slice(0,7)+"-01T00:00:00.000Z");
 const monthEnd=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+1,1));
 return {day,today,month,monthEnd,cashStart:fromZonedTime(day.slice(0,7)+"-01T00:00:00",zone),nextSeven:new Date(today.getTime()+7*dayMs),past90:new Date(today.getTime()-90*dayMs),recentWeek:new Date(today.getTime()-7*dayMs),priorWeek:new Date(today.getTime()-14*dayMs),last30:new Date(now.getTime()-30*dayMs),last60:new Date(now.getTime()-60*dayMs),last24:new Date(now.getTime()-dayMs),quoteExpiry:new Date(now.getTime()+3*dayMs),now};
}
type Periods=ReturnType<typeof managerPeriods>;
async function bookings(p:Periods):Promise<ManagerData["bookings"]>{
 const priorMonth=new Date(Date.UTC(p.month.getUTCFullYear(),p.month.getUTCMonth()-1,1));
 const days=Math.min(p.today.getUTCDate()-1,(p.month.getTime()-priorMonth.getTime())/dayMs);
 const [r]=await prisma.$queryRaw<ManagerData["bookings"][]>`
 SELECT count(*) FILTER(WHERE status='confirmed' AND date=${new Date(p.today.getTime()-dayMs)})::int "yesterdayCount",
 count(*) FILTER(WHERE status='confirmed' AND date=${new Date(p.today.getTime()-8*dayMs)})::int "priorWeekdayCount",
 count(*) FILTER(WHERE status='confirmed' AND date>=${p.month} AND date<${new Date(p.month.getTime()+days*dayMs)})::int "elapsedMonth",
 count(*) FILTER(WHERE status='confirmed' AND date>=${priorMonth} AND date<${new Date(priorMonth.getTime()+days*dayMs)})::int "priorElapsedMonth",
 ${days}::int "comparisonDays",
 (7-count(DISTINCT date) FILTER(WHERE status='confirmed' AND date>=${p.today} AND date<${p.nextSeven}))::int "daysWithoutConfirmed",
 count(*) FILTER(WHERE status='confirmed' AND date=${p.today})::int "todayCount",
 count(*) FILTER(WHERE status='confirmed' AND date>=${p.today} AND date<${p.nextSeven})::int "nextSevenCount",
 coalesce(sum("tierHours") FILTER(WHERE status='confirmed' AND date>=${p.today} AND date<${p.nextSeven}),0)::int "nextSevenHours",
 count(*) FILTER(WHERE status='confirmed' AND date>=${p.priorWeek} AND date<${p.recentWeek})::int "previousWeek",
 count(*) FILTER(WHERE status='confirmed' AND date>=${p.recentWeek} AND date<${p.today})::int "recentWeek",
 count(*) FILTER(WHERE status='pending_verification' AND date>=${p.today})::int "pendingReview",
 count(*) FILTER(WHERE status='pending_deposit' AND date>=${p.today})::int "pendingDeposit",
 count(*) FILTER(WHERE status IN ('pending_verification','pending_deposit') AND date<${p.today})::int "stalePending"
 FROM public."Booking" WHERE "archivedAt" IS NULL AND ((status='confirmed' AND date>=${priorMonth} AND date<${p.nextSeven}) OR status IN ('pending_verification','pending_deposit'))`;
 const mix=await prisma.$queryRaw<{kind:string;total:number}[]>`
 SELECT c.key AS kind,count(*)::int AS total FROM public."Booking" b
 JOIN public."PricingCategory" c ON c.id=b."categoryId"
 WHERE b.status='confirmed' AND b."archivedAt" IS NULL
 AND b.date>=${new Date(p.today.getTime()-30*dayMs)} AND b.date<${p.today}
 GROUP BY c.key`;
 const counts={reels30:0,podcast30:0,photo30:0,location30:0,editing30:0,other30:0};
 for(const {kind,total} of mix){
  const key=kind==="reels"?"reels30":kind==="podcast"?"podcast30":kind==="location"?"location30":/^(photo|photography)([-_]|$)/.test(kind)?"photo30":/^(editing|edit)([-_]|$)/.test(kind)?"editing30":"other30";
  counts[key]+=total;
 }
 return {...r,...counts};
}
async function finance(p:Periods):Promise<ManagerData["finance"]>{
 // Booking value, actual movements and historical balances are separate measures.
 // A redemption is already paid through its hours wallet: never flag it for duplicate collection.
 const [r]=await prisma.$queryRaw<ManagerData["finance"][]>`
 WITH month_sessions AS (
   SELECT count(*)::int "monthSessions",coalesce(sum(price),0)::float8 "monthValue"
   FROM public."Booking" WHERE status='confirmed' AND "archivedAt" IS NULL AND date>=${p.month} AND date<${p.monthEnd}
 ), past_balances AS (
   SELECT greatest(0,round(b.price*100)-coalesce(pay.net,0)) due
   FROM public."Booking" b
   LEFT JOIN LATERAL (SELECT sum(CASE kind WHEN 'payment' THEN "amountCents" WHEN 'refund' THEN -"amountCents" ELSE 0 END) net FROM public."BookingPayment" WHERE "bookingId"=b.id) pay ON true
   WHERE b.status='confirmed' AND b."archivedAt" IS NULL AND b.date<${p.today}
   AND NOT EXISTS (SELECT 1 FROM public."HoursEntry" h WHERE h."bookingId"=b.id AND h.kind='redeem')
 ), due AS (
   SELECT count(*) FILTER(WHERE due>0)::int "pastDueCount",coalesce(sum(due),0)::float8/100 "pastDueAmount" FROM past_balances
 ), booking_cash AS (
   SELECT coalesce(sum("amountCents") FILTER(WHERE kind='payment'),0)::float8/100 "bookingReceived",
          coalesce(sum("amountCents") FILTER(WHERE kind='refund'),0)::float8/100 "bookingRefunded"
   FROM public."BookingPayment" WHERE "createdAt">=${p.cashStart} AND "createdAt"<=${p.now}
 ), wallet_cash AS (
   SELECT coalesce(sum("amountCents") FILTER(WHERE kind='payment'),0)::float8/100 "walletReceived",
          coalesce(sum("amountCents") FILTER(WHERE kind='refund'),0)::float8/100 "walletRefunded"
   FROM public."WalletPayment" WHERE "createdAt">=${p.cashStart} AND "createdAt"<=${p.now}
 ) SELECT * FROM month_sessions CROSS JOIN due CROSS JOIN booking_cash CROSS JOIN wallet_cash`;
 return r;
}
async function quotations(p:Periods):Promise<ManagerData["quotations"]>{
 const [r]=await prisma.$queryRaw<ManagerData["quotations"][]>`
 SELECT count(*) FILTER(WHERE status IN ('sent','viewed') AND "expiresAt">=${p.now})::int "validOpen",
 count(*) FILTER(WHERE status IN ('sent','viewed') AND "expiresAt">=${p.now} AND "expiresAt"<${p.quoteExpiry})::int "expiring",
 count(*) FILTER(WHERE status IN ('sent','viewed') AND "expiresAt"<${p.now})::int "expiredOpen",
 count(*) FILTER(WHERE status='accepted' AND "acceptedAt">=${p.cashStart} AND "acceptedAt"<=${p.now})::int "acceptedThisMonth"
 FROM public."Quotation" WHERE "archivedAt" IS NULL`;
 return r;
}
async function editing(p:Periods):Promise<ManagerData["editing"]>{
 const [r]=await prisma.$queryRaw<ManagerData["editing"][]>`
 WITH leads AS (
 SELECT count(*) FILTER(WHERE follow=${p.day})::int "leadToday",
 count(*) FILTER(WHERE follow<${p.day})::int "leadLate",
 count(*) FILTER(WHERE follow<=${p.day} AND trim(owner)='')::int "leadUnassigned"
 FROM public."StudioLead" WHERE follow ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND follow<=${p.day}
 ), edits AS (
 SELECT count(*) FILTER(WHERE e.due=${p.day})::int "editToday",
 count(*) FILTER(WHERE e.due ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND e.due<${p.day})::int "editLate",
 count(*) FILTER(WHERE trim(e.editor)='')::int "editUnassigned"
 FROM public."StudioEdit" e JOIN public."Booking" b ON b.id=e.booking WHERE b.status='confirmed' AND b."archivedAt" IS NULL AND e.stage<>'delivered'
 ), repeat_candidates AS (
 SELECT count(DISTINCT b."customerPhone")::int "rebookCandidates"
 FROM public."Booking" b
 WHERE b.status='confirmed' AND b."archivedAt" IS NULL AND b.date>=${p.past90} AND b.date<${p.today} AND b."customerPhone"<>''
 AND NOT EXISTS (SELECT 1 FROM public."Booking" f WHERE f."customerPhone"=b."customerPhone" AND f.status='confirmed' AND f."archivedAt" IS NULL AND f.date>=${p.today})
 ) SELECT * FROM leads CROSS JOIN edits CROSS JOIN repeat_candidates`;
 return r;
}
async function marketing(p:Periods):Promise<ManagerData["marketing"]>{
 const [r]=await prisma.$queryRaw<ManagerData["marketing"][]>`
 WITH cohort AS (
 SELECT v."createdAt",v."openedBooking",EXISTS(SELECT 1 FROM public."ConversionBooking" c JOIN public."Booking" b ON b.id=c."bookingId" WHERE c."visitId"=v.id AND b.status='confirmed' AND b."archivedAt" IS NULL) converted,
 EXISTS(SELECT 1 FROM public."StudioEvent" e WHERE e.visit=v.id AND e.event='assistant') assistant,
 EXISTS(SELECT 1 FROM public."StudioEvent" e WHERE e.visit=v.id AND e.event='assistant_result') assistant_result,
 EXISTS(SELECT 1 FROM public."StudioEvent" e WHERE e.visit=v.id AND e.event='assistant_booking') assistant_booking,
 EXISTS(SELECT 1 FROM public."StudioEvent" e WHERE e.visit=v.id AND e.event='assistant_quote') assistant_quote
 FROM public."ConversionVisit" v WHERE v."createdAt">=${p.last60} AND v."createdAt"<=${p.now}
 )
 SELECT count(*) FILTER(WHERE "createdAt">=${p.last30})::int visits,
 count(*) FILTER(WHERE "createdAt">=${p.last30} AND "openedBooking")::int opened,
 count(*) FILTER(WHERE "createdAt">=${p.last30} AND converted)::int converted,
 count(*) FILTER(WHERE "createdAt">=${p.last30} AND assistant)::int "assistantVisits",
 count(*) FILTER(WHERE "createdAt">=${p.last30} AND assistant_result)::int "assistantResults",
 count(*) FILTER(WHERE "createdAt">=${p.last30} AND assistant_booking)::int "assistantBookingClicks",
 count(*) FILTER(WHERE "createdAt">=${p.last30} AND assistant_quote)::int "assistantQuoteClicks",
 count(*) FILTER(WHERE "createdAt">=${p.last30} AND assistant AND converted)::int "assistantConfirmedVisits",
 count(*) FILTER(WHERE "createdAt"<${p.last30})::int "priorVisits",
 count(*) FILTER(WHERE "createdAt"<${p.last30} AND converted)::int "priorConverted"
 FROM cohort`;
 return r;
}
async function health(p:Periods):Promise<ManagerData["health"]>{
 const [r]=await prisma.$queryRaw<Omit<ManagerData["health"],"waAutomatic">[]>`
 WITH incidents AS (SELECT coalesce(sum(hits),0)::int hits,count(DISTINCT operation)::int operations
 FROM public."StudioIncident" WHERE "lastSeen">=${p.last24} AND "lastSeen"<=${p.now}),
 ledger AS (SELECT count(*) FILTER(WHERE kind='booking_confirmed' AND status IN ('delivered','read'))::int "waDelivered",
 count(*) FILTER(WHERE kind='booking_confirmed' AND status IN ('failed','rejected'))::int "waFailed",
 count(*) FILTER(WHERE kind='booking_confirmed' AND status IN ('reserved','unknown'))::int "waUncertain",
 coalesce(sum("estimatedMicros"),0)::float8 "waEstimatedMicros"
 FROM public."WhatsAppMessage" WHERE month=${p.day.slice(0,7)}),
 queue AS (SELECT count(*) FILTER(WHERE state='review')::int "waReview" FROM public."WhatsAppJob"),
 quota AS (SELECT coalesce((SELECT "monthlyLimitMicros" FROM public."WhatsAppControl" WHERE id='main'),0)::int "waLimitMicros")
 SELECT * FROM incidents CROSS JOIN ledger CROSS JOIN queue CROSS JOIN quota`;
 const c=await prisma.whatsAppControl.findUnique({where:{id:"main"},select:{paused:true,automatic:true}});
 const config=whatsappConfig();
 return {...r,waAutomatic:Number(!!c&&!c.paused&&c.automatic&&config.mode==="live"&&config.automatic)};
}
const queries:{[K in ManagerModule]:(p:Periods)=>Promise<ManagerData[K]>}={bookings,finance,quotations,editing,marketing,health};
export async function buildStudioManagerReport(control:Control,topic:ManagerTopic,l:Language,now=new Date()){
 const scopes=reportScopes(control,topic),p=managerPeriods(now);
 return makeManagerReport(topic,l,scopes,await loadScopedManagerData(scopes,p,queries),now,p.day);
}

export async function buildStudioManagerChatReport(control:Control,topics:ManagerTopic[],l:Language,now=new Date()){
 const scopes=[...new Set(topics.flatMap(topic=>reportScopes(control,topic)))],p=managerPeriods(now);
 return makeManagerReport(topics[0],l,scopes,await loadScopedManagerData(scopes,p,queries),now,p.day);
}


// Shared raw aggregate snapshot for the executive engine; never expose raw business records.
export async function loadBulbulSnapshot(control:Control,l:Language,now=new Date()){
 const scopes=reportScopes(control,"overview"),p=managerPeriods(now);
 const read=await loadScopedManagerData(scopes,p,queries);
 const report=makeManagerReport("overview",l,scopes,read,now,p.day);
 // Failed/invalid modules must not drive goals or clear existing tasks.
 const data=Object.fromEntries(Object.entries(read).filter(([m])=>report.sections.some(s=>s.module===m))) as typeof read;
 return {scopes,report,data};
}

// Chat-only read of the same aggregate snapshot; no scans, task writes or data expansion.
export async function buildStudioManagerChatSnapshot(control:Control,topics:ManagerTopic[],l:Language,includeGoals:boolean,now=new Date()){
 const scopes=[...new Set(topics.flatMap(topic=>reportScopes(control,topic)))],p=managerPeriods(now);
 const read=await loadScopedManagerData(scopes,p,queries),report=makeManagerReport(topics[0],l,scopes,read,now,p.day);
 const valid=report.sections.map(s=>s.module);
 const data=Object.fromEntries(Object.entries(read).filter(([m])=>valid.includes(m as ManagerModule))) as ManagerState;
 const keys=goalDefinitions.filter(g=>valid.includes(g.module)).map(g=>g.key);
 let goals:null|ReturnType<typeof buildGoalViews>=null;
 if(includeGoals&&keys.length){
  try{
   const settings=await prisma.bulbulGoal.findMany({where:{period:p.day.slice(0,7),key:{in:keys}},select:{key:true,target:true,version:true}});
   goals=buildGoalViews(valid,data,settings,l);
  }catch{/* Distinguish unavailable targets from unconfigured targets. */}
 }
 return {report,data,goals};
}
