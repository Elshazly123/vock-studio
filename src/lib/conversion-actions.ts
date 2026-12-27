"use server";
import {z} from "zod";
import {cookies} from "next/headers";
import {prisma} from "./prisma";
import {getCurrentUser} from "./session";
import {SESSION_COOKIE_NAME,verifyAdminAccess} from "./auth";
import {limitIp} from "./public-limits";
import {CONVERSION_SOURCES,CONVERSION_CHANNELS,CONVERSION_ENTRIES,CONVERSION_EVENTS,conversionId,type ConversionRow} from "./conversion-policy";
import {pruneConversionVisits} from "./conversion-db";

const visitInput=z.object({id:z.string().regex(conversionId),source:z.enum(CONVERSION_SOURCES),channel:z.enum(CONVERSION_CHANNELS).optional(),entry:z.enum(CONVERSION_ENTRIES).optional(),event:z.enum(CONVERSION_EVENTS)}).strict();
export async function recordConversionVisit(input:unknown):Promise<boolean>{
 const p=visitInput.safeParse(input);if(!p.success)return false;
 try{
  if(verifyAdminAccess((await cookies()).get(SESSION_COOKIE_NAME)?.value))return false;
  if(!await limitIp("conversion-ip",120))return false;
  const {id,source,event,channel="unclassified",entry="unknown"}=p.data;
  await prisma.$transaction(async tx=>{
   const inserted=await tx.$executeRaw`
    INSERT INTO public."ConversionVisit"(id,source,"sawPortfolio","openedBooking")
    VALUES(${id},${source},${event==="portfolio"},${event==="booking"})
    ON CONFLICT(id) DO NOTHING
   `;
   if(inserted===1){
    // First recorded touch only. Existing StudioEvent keys and the cascading
    // visit FK allow fixed classifications without retaining extra identifiers.
    await tx.studioEvent.createMany({data:[{visit:id,event:"channel:"+channel},{visit:id,event:"entry:"+entry}],skipDuplicates:true});
   }else if(event==="portfolio"||event==="booking"){
    await tx.$executeRaw`
     UPDATE public."ConversionVisit" SET "sawPortfolio"="sawPortfolio" OR ${event==="portfolio"},"openedBooking"="openedBooking" OR ${event==="booking"}
     WHERE id=${id} AND "createdAt">CURRENT_TIMESTAMP-interval '1 day'
      AND ((${event==="portfolio"} AND NOT "sawPortfolio") OR (${event==="booking"} AND NOT "openedBooking"))
    `;
   }
   if(["service","video","whatsapp","package","quote","assistant","assistant_result","assistant_booking","assistant_quote"].includes(event)){
    await tx.$executeRaw`
     INSERT INTO public."StudioEvent"(visit,event)
     SELECT id,${event} FROM public."ConversionVisit" WHERE id=${id} AND "createdAt">CURRENT_TIMESTAMP-interval '1 day'
     ON CONFLICT(visit,event) DO NOTHING
    `;
   }
  });
  if(Math.random()<0.02)await pruneConversionVisits();
  return true;
 }catch{return false;}
}
export async function loadConversionReport(days:unknown):Promise<ConversionRow[]>{
 const actor=await getCurrentUser();
 if(!actor?.isOwner)throw Error("Forbidden");
 if(days!==7&&days!==30&&days!==90)throw Error("Invalid reporting period");
 const since=new Date(Date.now()-days*86400000);
 // A visit cohort is the shared denominator for every stage. All financial
 // amounts/statuses come from real non-archived bookings, never browser events.
 const rows=await prisma.$queryRaw<ConversionRow[]>`
  WITH cohort AS (
   SELECT id,source,"sawPortfolio","openedBooking" FROM public."ConversionVisit" WHERE "createdAt">=${since}
  ), events AS (
   SELECT e.visit,
    max(substring(e.event from 9)) FILTER (WHERE e.event IN ('channel:paid','channel:organic','channel:social','channel:messaging','channel:referral','channel:direct','channel:unclassified')) AS channel,
    max(substring(e.event from 7)) FILTER (WHERE e.event IN ('entry:home','entry:services','entry:pricing','entry:sets','entry:portfolio','entry:booking','entry:assistant','entry:unknown')) AS entry,
    bool_or(e.event='service') AS service,bool_or(e.event='package') AS package,
    bool_or(e.event='video') AS video,bool_or(e.event='whatsapp') AS whatsapp,bool_or(e.event='quote') AS quote,
    bool_or(e.event='assistant') AS assistant,bool_or(e.event='assistant_result') AS assistant_result,
    bool_or(e.event='assistant_booking') AS assistant_booking,bool_or(e.event='assistant_quote') AS assistant_quote
   FROM public."StudioEvent" e JOIN cohort v ON v.id=e.visit GROUP BY e.visit
  ), per_visit AS (
   SELECT v.id,v.source,v."sawPortfolio",v."openedBooking",
    count(b.id)::int AS bookings,
    count(b.id) FILTER (WHERE b.status IN ('pending_deposit','pending_verification'))::int AS pending,
    count(b.id) FILTER (WHERE b.status='confirmed')::int AS confirmed,
    count(b.id) FILTER (WHERE b.status='cancelled')::int AS cancelled,
    count(b.id) FILTER (WHERE b."paymentProofUrl" IS NOT NULL)::int AS receipts,
    coalesce(sum(b.price) FILTER (WHERE b.status='confirmed'),0)::float8 AS value
   FROM cohort v LEFT JOIN public."ConversionBooking" c ON c."visitId"=v.id
   LEFT JOIN public."Booking" b ON b.id=c."bookingId" AND b."archivedAt" IS NULL
   GROUP BY v.id,v.source,v."sawPortfolio",v."openedBooking"
  )
  SELECT v.source,coalesce(e.channel,'unclassified') AS channel,coalesce(e.entry,'unknown') AS entry,count(*)::int AS visits,
   count(*) FILTER (WHERE v."sawPortfolio")::int AS portfolio,
   count(*) FILTER (WHERE v."openedBooking")::int AS opened,
   count(*) FILTER (WHERE e.service)::int AS services,count(*) FILTER (WHERE e.package)::int AS packages,
   count(*) FILTER (WHERE e.video)::int AS videos,count(*) FILTER (WHERE e.whatsapp)::int AS whatsapp,
   count(*) FILTER (WHERE e.quote)::int AS quotes,count(*) FILTER (WHERE v.receipts>0)::int AS receipts,
   count(*) FILTER (WHERE v.bookings>0)::int AS "submittedVisits",
   count(*) FILTER (WHERE e.assistant)::int AS "assistantVisits",count(*) FILTER (WHERE e.assistant_result)::int AS "assistantResults",
   count(*) FILTER (WHERE e.assistant_booking)::int AS "assistantBookingClicks",count(*) FILTER (WHERE e.assistant_quote)::int AS "assistantQuoteClicks",
   count(*) FILTER (WHERE e.assistant AND v.confirmed>0)::int AS "assistantConfirmedVisits",
   count(*) FILTER (WHERE v.confirmed>0)::int AS "confirmedVisits",
   sum(v.bookings)::int AS bookings,sum(v.pending)::int AS pending,
   sum(v.confirmed)::int AS confirmed,sum(v.cancelled)::int AS cancelled,
   sum(v.value)::float8 AS "confirmedValue"
  FROM per_visit v LEFT JOIN events e ON e.visit=v.id GROUP BY v.source,e.channel,e.entry ORDER BY visits DESC,v.source
 `;
 return rows;
}
export async function funnel(days:number){
 const rows=await loadConversionReport(days);
 const sum=(key:"services"|"videos"|"whatsapp"|"packages"|"quotes"|"receipts")=>rows.reduce((n,r)=>n+r[key],0);
 return {service:sum("services"),video:sum("videos"),whatsapp:sum("whatsapp"),package:sum("packages"),quote:sum("quotes"),receipts:sum("receipts")};
}
