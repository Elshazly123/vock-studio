"use server";
import {prisma} from "./prisma";
import {getCurrentUser} from "./session";
import {studioToday} from "./booking-rules";
import {short,version,lead} from "./studio-workflow-core";
import {clientBookingAmounts,readClientFinancialSummary} from "./client-finance";
import {effectiveQuoteStatus,type QuoteStatus} from "./quotation-policy";
import {z} from "zod";
async function allowed(){const u=await getCurrentUser();if(!u||(!u.isOwner&&!u.canBookings))throw Error("Forbidden");return u}
type Overview={phone:string;name:string;sessions:number;total:number;net:number;due:number;hours:number;last:string};
export async function loadClientDirectory(search:string,skip:number,followOnly=false){
 await allowed();const q=short.parse(search);version.max(100000).parse(skip);if(typeof followOnly!=="boolean")throw Error("Invalid filter");
 const grouped=await prisma.$queryRaw<{customerPhone:string}[]>`
 WITH customers AS (SELECT "customerPhone","customerName",date AS activity FROM public."Booking" UNION ALL SELECT "customerPhone","customerName","createdAt" FROM public."HoursWallet")
 SELECT c."customerPhone" FROM customers c LEFT JOIN public."StudioLead" l ON l.phone=c."customerPhone"
 WHERE (${q}='' OR strpos(c."customerPhone",${q})>0 OR strpos(lower(c."customerName"),lower(${q}))>0)
 AND (NOT ${followOnly} OR (l.follow>'' AND l.follow<=${studioToday()}))
 GROUP BY c."customerPhone" ORDER BY max(c.activity) DESC,c."customerPhone" ASC OFFSET ${skip} LIMIT 31`;
 const phones=grouped.slice(0,30).map(b=>b.customerPhone);
 if(!phones.length)return {items:[],more:false};
 const [data,leads]=await Promise.all([
  prisma.$queryRaw<Overview[]>`
    WITH base AS (SELECT id,"customerPhone","customerName",date,status,price,"archivedAt" FROM public."Booking" WHERE "customerPhone"=ANY(${phones}::text[])),
    people AS (SELECT id,"customerPhone","customerName",date FROM base UNION ALL SELECT id,"customerPhone","customerName","createdAt" AS date FROM public."HoursWallet" WHERE "customerPhone"=ANY(${phones}::text[])),
    latest AS (SELECT DISTINCT ON ("customerPhone") "customerPhone" phone,"customerName" name,date FROM people ORDER BY "customerPhone",date DESC,id DESC),
    paid AS (SELECT p."bookingId",sum(CASE WHEN p.kind='payment' THEN p."amountCents" WHEN p.kind='refund' THEN -p."amountCents" ELSE 0 END) cents FROM public."BookingPayment" p JOIN base b ON b.id=p."bookingId" GROUP BY p."bookingId"),
    sums AS (SELECT b."customerPhone" phone,count(*) FILTER (WHERE b.status='confirmed' AND b."archivedAt" IS NULL)::int sessions,coalesce(sum(b.price) FILTER (WHERE b.status='confirmed' AND b."archivedAt" IS NULL),0)::float8 total,coalesce(sum(coalesce(p.cents,0)),0)::float8/100 net,coalesce(sum(greatest(0,round(b.price*100)-coalesce(p.cents,0))) FILTER (WHERE b.status='confirmed' AND b."archivedAt" IS NULL),0)::float8/100 due FROM base b LEFT JOIN paid p ON p."bookingId"=b.id GROUP BY b."customerPhone"),
    wallets AS (SELECT w."customerPhone" phone,sum(w."remainingHours") FILTER (WHERE w."expiresAt">now() AND i.state='active')::int hours,coalesce(sum(w."paidAmount"),0)::float8 sold,coalesce(sum(p.net),0)::float8/100 net FROM public."HoursWallet" w LEFT JOIN public."HoursWalletInfo" i ON i."walletId"=w.id LEFT JOIN LATERAL (SELECT coalesce(sum(CASE WHEN kind='payment' THEN "amountCents" WHEN kind='refund' THEN -"amountCents" ELSE 0 END),0) net FROM public."WalletPayment" WHERE "walletId"=w.id) p ON true WHERE w."customerPhone"=ANY(${phones}::text[]) GROUP BY w."customerPhone")
    SELECT l.phone,l.name,to_char(l.date,'YYYY-MM-DD') last,coalesce(s.sessions,0) sessions,coalesce(s.total,0)+coalesce(w.sold,0) total,coalesce(s.net,0)+coalesce(w.net,0) net,coalesce(s.due,0) due,coalesce(w.hours,0) hours FROM latest l LEFT JOIN sums s ON s.phone=l.phone LEFT JOIN wallets w ON w.phone=l.phone`,
  prisma.studioLead.findMany({where:{phone:{in:phones}},select:{phone:true,owner:true,source:true,follow:true}})
 ]);
 return {more:grouped.length>30,items:phones.flatMap(phone=>{const item=data.find(r=>r.phone===phone);return item?[{...item,lead:leads.find(l=>l.phone===phone)}]:[]})};
}
export async function loadClientProfile(phone:unknown,page:unknown){
 const u=await allowed();
 const p=z.string().regex(/^[+0-9 ()-]{1,30}$/).parse(phone);
 const n=z.number().int().min(0).max(10000).parse(page);
 return prisma.$transaction(async tx=>{
 const [leadInfo,sessionsTotal,bookings,wallets,staff,quoteRows,summary]=await Promise.all([
  tx.studioLead.findUnique({where:{phone:p}}),
  tx.booking.count({where:{customerPhone:p}}),
  tx.booking.findMany({where:{customerPhone:p},orderBy:[{date:"desc"},{id:"desc"}],skip:n*25,take:25,select:{id:true,date:true,startTime:true,customerName:true,status:true,archivedAt:true,price:true,tierHours:true,category:{select:{label:true}},set:{select:{name:true}},financialEntries:{select:{kind:true,amountCents:true}}}}),
  tx.hoursWallet.findMany({where:{customerPhone:p},orderBy:{expiresAt:"desc"},take:30,select:{id:true,customerName:true,serviceKey:true,totalHours:true,remainingHours:true,expiresAt:true,info:{select:{state:true}}}}),
  tx.teamMember.findMany({where:{canBookings:true},orderBy:{name:"asc"},take:100,select:{name:true}}),
  (u.isOwner||u.canQuotations)?tx.$queryRaw<{id:string;reference:string;status:string;total:number;expiresAt:Date}[]>`SELECT q.id,q.reference,q.status,q.total,q."expiresAt" FROM public."StudioQuote" l JOIN public."Booking" b ON b.id=l.booking JOIN public."Quotation" q ON q.id=l.quote WHERE b."customerPhone"=${p} UNION SELECT q.id,q.reference,q.status,q.total,q."expiresAt" FROM public."HoursWalletInfo" i JOIN public."HoursWallet" w ON w.id=i."walletId" JOIN public."Quotation" q ON q.id=i."quoteId" WHERE w."customerPhone"=${p} ORDER BY "expiresAt" DESC LIMIT 30`:[],
  readClientFinancialSummary(tx,p)
 ]);
 const latest=bookings[0]??await tx.booking.findFirst({where:{customerPhone:p},orderBy:{date:"desc"},select:{customerName:true}})??wallets[0];
 if(!latest)throw Error("Client not found");
 const jobs=bookings.length?await tx.studioEdit.findMany({where:{booking:{in:bookings.map(b=>b.id)}}}):[];
 return {phone:p,name:latest.customerName,lead:leadInfo,staff:staff.map(s=>s.name),total:sessionsTotal,summary,
  quotesAllowed:u.isOwner||u.canQuotations,quotes:quoteRows.map(q=>({...q,status:effectiveQuoteStatus(q.status as QuoteStatus,q.expiresAt,new Date()),expiresAt:q.expiresAt.toISOString()})),
  wallets:wallets.map(w=>({...w,expiresAt:w.expiresAt.toISOString()})),
  sessions:bookings.map(({financialEntries,date,archivedAt,...b})=>({...b,archived:!!archivedAt,date:date.toISOString().slice(0,10),...clientBookingAmounts(b.status,archivedAt,b.price,financialEntries),job:jobs.find(j=>j.booking===b.id)}))};
 },{isolationLevel:"RepeatableRead",timeout:12000});
}
