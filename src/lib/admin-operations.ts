"use server";
import {prisma} from "./prisma";
import {getCurrentUser} from "./session";
import {studioToday,dateRange} from "./booking-rules";
import {fromZonedTime} from "date-fns-tz";
import {DAILY_SLOTS} from "./types";
import {REPORT_PERIODS,reportWindow,ratio,type ReportPeriod} from "./admin-insights";
import {walletCashTotals} from "./wallet-finance-policy";
import {recordIncident} from "./incidents";

export async function loadOperationsNotifications(){
 const u=await getCurrentUser();if(!u)throw Error("Forbidden");
 const today=studioToday(),now=new Date(),since=new Date(now.getTime()-7*86400000);
 const result:Record<string,number>={};
 // Each query is a bounded aggregate; nothing is stored or polled.
 const work:Promise<void>[]=[];
 if(u.canBookings){
  work.push((async()=>{result.walletExpiry=await prisma.hoursWallet.count({where:{remainingHours:{gt:0},info:{is:{state:"active"}},expiresAt:{gt:now,lte:new Date(now.getTime()+7*86400000)}}})})());
  work.push((async()=>{const [review,deposit,follow,edits,unpaid]=await Promise.all([
   prisma.booking.count({where:{status:"pending_verification"}}),
   prisma.booking.count({where:{status:"pending_deposit",createdAt:{gte:new Date(now.getTime()-2*3600000)}}}),
   prisma.studioLead.count({where:{follow:{gt:"",lte:today}}}),
   prisma.$queryRaw<{n:number}[]>`SELECT count(*)::int n FROM public."StudioEdit" e JOIN public."Booking" b ON b.id=e.booking WHERE b.status='confirmed' AND e.stage<>'delivered' AND e.due>'' AND e.due<=${today}`,
   prisma.$queryRaw<{n:number}[]>`SELECT count(*)::int n FROM public."Booking" b LEFT JOIN LATERAL (SELECT coalesce(sum(CASE WHEN p.kind='payment' THEN p."amountCents" WHEN p.kind='refund' THEN -p."amountCents" ELSE 0 END),0) net FROM public."BookingPayment" p WHERE p."bookingId"=b.id) p ON true WHERE b.status='confirmed' AND b.date<${dateRange(today).gte} AND round(b.price*100)>p.net`
  ]);Object.assign(result,{review,deposit,follow,edits:edits[0]?.n??0,unpaid:unpaid[0]?.n??0})})());
 }
 if(u.isOwner||u.canQuotations)work.push((async()=>{
  const [expired,accepted]=await Promise.all([
   prisma.quotation.count({where:{status:{in:["sent","viewed"]},expiresAt:{gte:since,lte:now}}}),
   prisma.$queryRaw<{n:number}[]>`SELECT count(*)::int n FROM public."Quotation" q LEFT JOIN public."StudioQuote" s ON s.quote=q.id LEFT JOIN public."HoursWalletInfo" w ON w."quoteId"=q.id WHERE q.status='accepted' AND s.quote IS NULL AND w."quoteId" IS NULL`
  ]);Object.assign(result,{expired,accepted:accepted[0]?.n??0});
 })());
 if(u.isOwner)work.push((async()=>{result.incidents=await prisma.studioIncident.count({where:{lastSeen:{gte:since}}})})());
 try{await Promise.all(work);return {counts:result,at:now.toISOString()}}catch(e){await recordIncident("admin.notifications",e);throw Error("Notifications unavailable")}
}

export async function searchAdmin(input:unknown){
 const u=await getCurrentUser();if(!u)throw Error("Forbidden");
 if(typeof input!=="string"||input.trim().length<2||input.trim().length>100)throw Error("Invalid search");
 const q=input.trim();
 const bookingWhere={OR:[{id:{equals:q}},{customerName:{contains:q,mode:"insensitive" as const}},{customerPhone:{contains:q}}]};
 const [bookings,quotes]=await Promise.all([
  u.canBookings?prisma.booking.findMany({where:bookingWhere,orderBy:[{date:"desc"},{id:"desc"}],take:12,select:{id:true,customerName:true,customerPhone:true,status:true,date:true,startTime:true}}):[],
  u.isOwner||u.canQuotations?prisma.quotation.findMany({where:{OR:[{id:q},{reference:{contains:q,mode:"insensitive"}},{client:{contains:q,mode:"insensitive"}},{project:{contains:q,mode:"insensitive"}}]},take:12,orderBy:{createdAt:"desc"},select:{id:true,reference:true,client:true,project:true,status:true}}):[]
 ]);
 const seen=new Set<string>();
 return {bookings:bookings.map(b=>({...b,date:b.date.toISOString().slice(0,10)})),clients:bookings.filter(b=>{if(seen.has(b.customerPhone))return false;seen.add(b.customerPhone);return true}).map(b=>({id:b.id,name:b.customerName,phone:b.customerPhone})),quotes};
}

export async function loadAdminActivity(days:unknown){
 const u=await getCurrentUser();if(!u?.isOwner)throw Error("Forbidden");
 if(!REPORT_PERIODS.includes(days as ReportPeriod))throw Error("Invalid period");
 const since=new Date(Date.now()-Number(days)*86400000);
 const [booking,account]=await Promise.all([
  prisma.bookingAudit.findMany({where:{createdAt:{gte:since}},orderBy:[{createdAt:"desc"},{id:"desc"}],take:100,select:{id:true,bookingId:true,actorId:true,event:true,createdAt:true}}),
  prisma.accountAudit.findMany({where:{createdAt:{gte:since}},orderBy:[{createdAt:"desc"},{id:"desc"}],take:100,select:{id:true,actorId:true,event:true,createdAt:true,memberId:true}})
 ]);
 const actors=[...new Set([...booking.map(b=>b.actorId),...account.flatMap(a=>[a.actorId,a.memberId])].filter((x):x is string=>!!x))];
 const staff=actors.length?await prisma.teamMember.findMany({where:{id:{in:actors}},select:{id:true,name:true}}):[];
 const name=(id:string|null)=>id?staff.find(m=>m.id===id)?.name??"—":null;
 const rows=[...booking.map(b=>({id:"b-"+b.id,kind:"booking",target:b.bookingId,event:b.event,actor:name(b.actorId),at:b.createdAt.toISOString()})),...account.map(a=>({id:"a-"+a.id,kind:"account",target:name(a.memberId),event:a.event,actor:name(a.actorId),at:a.createdAt.toISOString()}))].sort((a,b)=>b.at.localeCompare(a.at)||a.id.localeCompare(b.id)).slice(0,100);
 return {rows,limited:booking.length+account.length>=100};
}

export async function loadExecutiveReport(input:unknown){
 const u=await getCurrentUser();if(!u?.isOwner||!u.canBookings)throw Error("Forbidden");
 if(!REPORT_PERIODS.includes(input as ReportPeriod))throw Error("Invalid period");
 const days=input as ReportPeriod,window=reportWindow(studioToday(),days);
 const start=dateRange(window.start).gte,end=dateRange(window.end).gte;
 const cashStart=fromZonedTime(window.start+"T00:00:00","Africa/Cairo"),cashEnd=fromZonedTime(window.end+"T00:00:00","Africa/Cairo");
 const confirmed={status:"confirmed",date:{gte:start,lt:end}};
 try{
 const [totals,finance,wallets,repeat,occupancy,services,sets,crmSources,staffOps,quoteOps,conversion,balances]=await Promise.all([
  prisma.booking.aggregate({where:confirmed,_count:{_all:true},_sum:{price:true,tierHours:true}}),
  prisma.bookingPayment.groupBy({by:["kind"],where:{createdAt:{gte:cashStart,lt:cashEnd},kind:{in:["payment","refund"]}},_sum:{amountCents:true}}),
  prisma.walletPayment.groupBy({by:["kind"],where:{createdAt:{gte:cashStart,lt:cashEnd}},_sum:{amountCents:true}}),
  prisma.$queryRaw<{clients:number;returning:number}[]>`
   WITH p AS (SELECT "customerPhone",max(date) last_date,count(*) n FROM public."Booking" WHERE status='confirmed' AND date>=${start} AND date<${end} GROUP BY "customerPhone")
   SELECT count(*)::int clients,count(*) FILTER(WHERE p.n>1 OR EXISTS(SELECT 1 FROM public."Booking" b WHERE b.status='confirmed' AND b."customerPhone"=p."customerPhone" AND b.date<${start}))::int "returning" FROM p`,
  // A single studio-wide capacity. Count distinct public start-hour intervals, including the one-hour reset; exclude full-site closures.
  prisma.$queryRaw<{weekday:number;hour:string;slots:number;occupied:number}[]>`
    WITH days AS (SELECT d::date AS calendar_day FROM generate_series(${start}::date,(${end}::date-1),interval '1 day') d WHERE NOT EXISTS (SELECT 1 FROM public."BlockedSlot" b WHERE b."setId" IS NULL AND b.date::date=d::date)),
    grid AS (SELECT calendar_day,t,calendar_day+t::time AS slot FROM days CROSS JOIN unnest(${DAILY_SLOTS}::text[]) AS times(t))
    SELECT extract(dow from calendar_day)::int weekday,t AS hour,count(*)::int slots,
    count(*) FILTER(WHERE EXISTS(SELECT 1 FROM public."Booking" b WHERE b.status='confirmed' AND b.date>=${new Date(start.getTime()-2*86400000)} AND b.date<${end}
     AND b.date::date+b."startTime"::time < grid.slot+interval '1 hour'
     AND b.date::date+b."startTime"::time+make_interval(hours=>b."tierHours"+1)>grid.slot))::int occupied
    FROM grid GROUP BY weekday,t ORDER BY weekday,t`,
  prisma.$queryRaw<{label:string;count:number;hours:number}[]>`SELECT c.label,count(*)::int count,sum(b."tierHours")::int hours FROM public."Booking" b JOIN public."PricingCategory" c ON c.id=b."categoryId" WHERE b.status='confirmed' AND b.date>=${start} AND b.date<${end} GROUP BY c.id,c.label ORDER BY count DESC,c.label LIMIT 12`,
  prisma.$queryRaw<{label:string;count:number;hours:number}[]>`SELECT s.name label,count(*)::int count,sum(b."tierHours")::int hours FROM public."Booking" b JOIN public."Set" s ON s.id=b."setId" WHERE b.status='confirmed' AND b.date>=${start} AND b.date<${end} GROUP BY s.id,s.name ORDER BY count DESC,s.name LIMIT 12`,
  prisma.$queryRaw<{label:string;count:number}[]>`SELECT coalesce(nullif(trim(l.source),''),'—') label,count(*)::int count FROM public."Booking" b LEFT JOIN public."StudioLead" l ON l.phone=b."customerPhone" WHERE b.status='confirmed' AND b.date>=${start} AND b.date<${end} GROUP BY 1 ORDER BY count DESC,label LIMIT 15`,
  prisma.$queryRaw<{actor:string;name:string;confirmed:number;manual:number;editing:number}[]>`
    SELECT a."actorId" actor,coalesce(t.name,'—') name,
    count(distinct a."bookingId") FILTER(WHERE a.event='booking.confirmed')::int confirmed,
    count(distinct a."bookingId") FILTER(WHERE a.event='booking.created_manual')::int manual,
    count(distinct a."bookingId") FILTER(WHERE a.event='editing.delivered')::int editing
    FROM public."BookingAudit" a LEFT JOIN public."TeamMember" t ON t.id=a."actorId"
    WHERE a."createdAt">=${cashStart} AND a."createdAt"<${cashEnd} AND a."actorId" IS NOT NULL AND a.event IN ('booking.confirmed','booking.created_manual','editing.delivered')
    GROUP BY a."actorId",t.name ORDER BY confirmed DESC,manual DESC,editing DESC LIMIT 100`,
  prisma.$queryRaw<{actor:string;name:string;issued:number;accepted:number}[]>`
    SELECT q."createdBy" actor,coalesce(t.name,'—') name,count(*) FILTER(WHERE q.status<>'draft')::int issued,count(*) FILTER(WHERE q.status='accepted')::int accepted
    FROM public."Quotation" q LEFT JOIN public."TeamMember" t ON t.id=q."createdBy" WHERE q."createdAt">=${cashStart} AND q."createdAt"<${cashEnd} GROUP BY q."createdBy",t.name ORDER BY issued DESC LIMIT 100`,
  prisma.$queryRaw<{source:string;visits:number;confirmedVisits:number;confirmed:number;confirmedValue:number}[]>`
    WITH per_visit AS (SELECT v.id,v.source,count(b.id) FILTER(WHERE b.status='confirmed')::int confirmed,coalesce(sum(b.price) FILTER(WHERE b.status='confirmed'),0)::float8 value
      FROM public."ConversionVisit" v LEFT JOIN public."ConversionBooking" c ON c."visitId"=v.id LEFT JOIN public."Booking" b ON b.id=c."bookingId" WHERE v."createdAt">=${cashStart} AND v."createdAt"<${cashEnd} GROUP BY v.id,v.source)
    SELECT source,count(*)::int visits,count(*) FILTER(WHERE confirmed>0)::int "confirmedVisits",sum(confirmed)::int confirmed,sum(value)::float8 "confirmedValue" FROM per_visit GROUP BY source ORDER BY confirmed DESC,visits DESC`,
  prisma.$queryRaw<{n:number;due:number}[]>`SELECT count(*) FILTER(WHERE round(b.price*100)>p.net)::int n,coalesce(sum(greatest(0,round(b.price*100)-p.net)),0)::float8/100 due FROM public."Booking" b LEFT JOIN LATERAL(SELECT coalesce(sum(CASE WHEN p.kind='payment' THEN p."amountCents" WHEN p.kind='refund' THEN -p."amountCents" ELSE 0 END),0) net FROM public."BookingPayment" p WHERE p."bookingId"=b.id) p ON true WHERE b.status='confirmed' AND b.date>=${start} AND b.date<${end}`
 ]);
 const bookingPayments=finance.find(p=>p.kind==="payment")?._sum.amountCents??0,bookingRefunds=finance.find(p=>p.kind==="refund")?._sum.amountCents??0;
 const walletSales=wallets.find(p=>p.kind==="payment")?._sum.amountCents??0,walletRefunds=wallets.find(p=>p.kind==="refund")?._sum.amountCents??0;
 const {payments,refunds}=walletCashTotals(bookingPayments,bookingRefunds,walletSales,walletRefunds);
 const available=occupancy.reduce((n,r)=>n+r.slots,0),occupied=occupancy.reduce((n,r)=>n+r.occupied,0);
 const people=repeat[0]??{clients:0,returning:0};
 const visits=conversion.reduce((n,r)=>n+r.visits,0),converted=conversion.reduce((n,r)=>n+r.confirmedVisits,0);
 return {window,bookings:totals._count._all,booked:totals._sum.price??0,hours:totals._sum.tierHours??0,payments:payments/100,refunds:refunds/100,net:(payments-refunds)/100,walletSales:walletSales/100,walletRefunds:walletRefunds/100,walletNet:(walletSales-walletRefunds)/100,bookingNet:(bookingPayments-bookingRefunds)/100,due:balances[0]?.due??0,dueCount:balances[0]?.n??0,clients:people.clients,returning:people.returning,repeatRate:ratio(people.returning,people.clients),available,occupied,occupancyRate:ratio(occupied,available),occupancy,services,sets,crmSources,staffOps,quoteOps,conversion,visits,converted,conversionRate:ratio(converted,visits)};
 }catch(e){await recordIncident("admin.reports",e);throw Error("Report unavailable")}
}

export async function loadOutstandingBookings(){
 const u=await getCurrentUser();if(!u?.canBookings)throw Error("Forbidden");
 const today=dateRange(studioToday()).gte;
 const rows=await prisma.$queryRaw<{id:string;name:string;date:string;due:number;all_count:number;all_due:number}[]>`
  WITH outstanding AS (
    SELECT b.id,b."customerName" name,to_char(b.date,'YYYY-MM-DD') date,greatest(0,round(b.price*100)-p.net)::float8/100 due
    FROM public."Booking" b LEFT JOIN LATERAL(SELECT coalesce(sum(CASE WHEN kind='payment' THEN "amountCents" WHEN kind='refund' THEN -"amountCents" ELSE 0 END),0) net FROM public."BookingPayment" WHERE "bookingId"=b.id) p ON true
    WHERE b.status='confirmed' AND b.date<${today} AND round(b.price*100)>p.net
  ) SELECT *,count(*) OVER()::int all_count,sum(due) OVER()::float8 all_due FROM outstanding ORDER BY date DESC,id DESC LIMIT 50`;
 return {count:rows[0]?.all_count??0,total:rows[0]?.all_due??0,rows:rows.map(({all_count,all_due,...r})=>r)};
}


