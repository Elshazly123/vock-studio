import {prisma} from "./prisma";
import {managerStatusLabels,boundConsent,presentationStatus} from "./whatsapp-manager-policy";
import {statusLabels} from "./whatsapp-policy";
import {bookingRequestState} from "./booking-rules";
import {formatInTimeZone} from "date-fns-tz";
import type {Prisma} from "@prisma/client";
export const PAGE_SIZE=50;
export async function queryBookingPage(page:number,search:string,status:string,db:Pick<Prisma.TransactionClient,"booking"|"$queryRaw">=prisma){
 const where:Prisma.BookingWhereInput={...(status==="archived"?{status:"cancelled",archivedAt:{not:null}}:{archivedAt:null,status:status||{in:["confirmed","pending_deposit","pending_verification"]}}),...(search?{OR:[{id:search},{customerName:{contains:search,mode:"insensitive"}},{customerPhone:{contains:search}}]}:{})};
 const [total,rows]=await Promise.all([db.booking.count({where}),db.booking.findMany({where,skip:(page-1)*PAGE_SIZE,take:PAGE_SIZE,orderBy:[{date:"desc"},{startTime:"desc"},{id:"desc"}],select:{id:true,customerName:true,customerPhone:true,date:true,startTime:true,depositAmount:true,status:true,tierHours:true,reelCount:true,reelPackageName:true,createdAt:true,whatsappConsentAt:true,whatsappConsentPhone:true,whatsappConsentSource:true,set:{select:{name:true}},category:{select:{label:true}}}})]);
 // Fetch proof presence only, not the base64 bytes.
 const proofs=rows.length?await db.$queryRaw<{id:string}[]>`SELECT id FROM public."Booking" WHERE id=ANY(${rows.map(r=>r.id)}::text[]) AND "paymentProofUrl" IS NOT NULL`:[];
 // Include conflicting requests outside the current page and search filters.
 const now=new Date(),cairoNow=formatInTimeZone(now,"Africa/Cairo","yyyy-MM-dd HH:mm:ss");
 const pending=rows.filter(b=>b.status==="pending_deposit"||b.status==="pending_verification").map(b=>b.id);
 const clashes=pending.length?await db.$queryRaw<{id:string;confirmed:boolean;proof:boolean}[]>`
 SELECT b.id,bool_or(o.status='confirmed') AS confirmed,bool_or(o.status='pending_verification') AS proof
 FROM public."Booking" b JOIN public."Booking" o ON o.id<>b.id
 AND (o.status IN ('confirmed','pending_verification') OR (o.status='pending_deposit' AND o."createdAt">${new Date(now.getTime()-7200000)} AND o.date::date+o."startTime"::time > ${cairoNow}::timestamp))
 AND o.date BETWEEN b.date - interval '2 days' AND b.date + interval '2 days'
 AND o.date::date+o."startTime"::time < b.date::date+b."startTime"::time+make_interval(hours=>b."tierHours"+1)
 AND b.date::date+b."startTime"::time < o.date::date+o."startTime"::time+make_interval(hours=>o."tierHours"+1)
 WHERE b.id=ANY(${pending}::text[]) GROUP BY b.id`:[];
 const warnings=new Map(clashes.map(c=>[c.id,c.confirmed?"confirmed":c.proof?"review":"pending"]));
 const ids=new Set(proofs.map(p=>p.id));
 const bookingIds=rows.map(r=>r.id);
 // Bulk status projection; no message IDs, unmasked recipients, or raw provider payload.
 const [messages,jobs]=bookingIds.length?await Promise.all([
  db.$queryRaw<{sourceId:string;status:string}[]>`SELECT DISTINCT ON ("sourceId") "sourceId",status FROM public."WhatsAppMessage" WHERE kind='booking_confirmed' AND "sourceId"=ANY(${bookingIds}::text[]) ORDER BY "sourceId","createdAt" DESC,id DESC`,
  db.$queryRaw<{bookingId:string;state:string}[]>`SELECT "bookingId",state FROM public."WhatsAppJob" WHERE "bookingId"=ANY(${bookingIds}::text[])`
 ]):[[],[]];
 const states=new Map(messages.map(m=>[m.sourceId,m.status])),queued=new Map(jobs.map(j=>[j.bookingId,j.state]));
 return {total,page,pageSize:PAGE_SIZE,rows:rows.map(row=>{
  const state=presentationStatus(states.get(row.id),queued.get(row.id),!!boundConsent(row),row.status);
  const {whatsappConsentPhone: _phone,whatsappConsentAt: _at,whatsappConsentSource: _source,...safe}=row;
  return {...safe,whatsappState:state,whatsappLabel:statusLabels[state]??managerStatusLabels[state]??"راجع السجل",requestState:bookingRequestState(row.status,row.createdAt,row.date.toISOString().slice(0,10),row.startTime,now),conflict:warnings.get(row.id),date:row.date.toISOString(),createdAt:row.createdAt.toISOString(),paymentProofUrl:ids.has(row.id)?"/admin/receipts/"+row.id:null};
 })};
}



