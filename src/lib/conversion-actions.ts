"use server";
import {z} from "zod";
import {cookies} from "next/headers";
import {prisma} from "./prisma";
import {getCurrentUser} from "./session";
import {SESSION_COOKIE_NAME,verifyAdminAccess} from "./auth";
import {limitIp} from "./public-limits";
import {CONVERSION_SOURCES,CONVERSION_EVENTS,conversionId,type ConversionRow} from "./conversion-policy";
import {pruneConversionVisits} from "./conversion-db";
const visitInput=z.object({id:z.string().regex(conversionId),source:z.enum(CONVERSION_SOURCES),event:z.union([z.enum(CONVERSION_EVENTS),z.enum(['service','video','whatsapp','package'])])}).strict();
export async function recordConversionVisit(input:unknown):Promise<boolean>{
 const p=visitInput.safeParse(input);if(!p.success)return false;
 try{
  if(verifyAdminAccess((await cookies()).get(SESSION_COOKIE_NAME)?.value))return false;
  if(!await limitIp("conversion-ip",120))return false;
  const {id,source,event}=p.data;
  await prisma.$executeRaw`
   INSERT INTO public."ConversionVisit"(id,source,"sawPortfolio","openedBooking")
   VALUES(${id},${source},${event==="portfolio"},${event==="booking"})
   ON CONFLICT(id) DO UPDATE SET
    "sawPortfolio"="ConversionVisit"."sawPortfolio" OR EXCLUDED."sawPortfolio",
    "openedBooking"="ConversionVisit"."openedBooking" OR EXCLUDED."openedBooking"
   WHERE "ConversionVisit"."createdAt">CURRENT_TIMESTAMP-interval '1 day'
    AND ((EXCLUDED."sawPortfolio" AND NOT "ConversionVisit"."sawPortfolio") OR (EXCLUDED."openedBooking" AND NOT "ConversionVisit"."openedBooking"))
  `;
  if(["service","video","whatsapp","package"].includes(event)){
   await prisma.studioEvent.upsert({where:{visit_event:{visit:id,event}},create:{visit:id,event},update:{}});
  }
  if(Math.random()<0.02)await pruneConversionVisits();
  return true;
 }catch{return false;}
}
export async function loadConversionReport(days:unknown):Promise<ConversionRow[]>{
 const actor=await getCurrentUser();
 if(!actor?.isOwner)throw Error("Forbidden");
 if(days!==7&&days!==30&&days!==90)throw Error("Invalid reporting period");
 const since=new Date(Date.now()-days*86400000);
 // Cohort by first recorded visit; status and value are always read from Booking,
 // not browser events. No customer data is selected or returned.
 const rows=await prisma.$queryRaw<ConversionRow[]>`
  WITH cohort AS (
   SELECT id,source,"sawPortfolio","openedBooking" FROM public."ConversionVisit" WHERE "createdAt">=${since}
  ), per_visit AS (
   SELECT v.id,v.source,v."sawPortfolio",v."openedBooking",
    count(b.id)::int AS bookings,
    count(b.id) FILTER (WHERE b.status IN ('pending_deposit','pending_verification'))::int AS pending,
    count(b.id) FILTER (WHERE b.status='confirmed')::int AS confirmed,
    count(b.id) FILTER (WHERE b.status='cancelled')::int AS cancelled,
    coalesce(sum(b.price) FILTER (WHERE b.status='confirmed'),0)::float8 AS value
   FROM cohort v LEFT JOIN public."ConversionBooking" c ON c."visitId"=v.id
   LEFT JOIN public."Booking" b ON b.id=c."bookingId"
   GROUP BY v.id,v.source,v."sawPortfolio",v."openedBooking"
  )
  SELECT source,count(*)::int AS visits,
   count(*) FILTER (WHERE "sawPortfolio")::int AS portfolio,
   count(*) FILTER (WHERE "openedBooking")::int AS opened,
   count(*) FILTER (WHERE bookings>0)::int AS "submittedVisits",
   count(*) FILTER (WHERE confirmed>0)::int AS "confirmedVisits",
   sum(bookings)::int AS bookings,sum(pending)::int AS pending,
   sum(confirmed)::int AS confirmed,sum(cancelled)::int AS cancelled,
   sum(value)::float8 AS "confirmedValue"
  FROM per_visit GROUP BY source ORDER BY visits DESC,source
 `;
 return rows;
}

export async function funnel(days:number){
 if(!(await getCurrentUser())?.isOwner||![7,30,90].includes(days))throw Error("Forbidden");
 const since=new Date(Date.now()-days*86400000);
 const counts=await prisma.studioEvent.groupBy({by:["event"],where:{created:{gte:since}},_count:{_all:true}});
 const receipts=await prisma.$queryRaw<{n:number}[]>`SELECT count(distinct c."visitId")::int n FROM public."ConversionBooking" c JOIN public."Booking" b ON b.id=c."bookingId" JOIN public."ConversionVisit" v ON v.id=c."visitId" WHERE v."createdAt">=${since} AND b."paymentProofUrl" IS NOT NULL`;
 return Object.fromEntries([...counts.map(c=>[c.event,c._count._all] as const),["receipts",receipts[0]?.n??0] as const]) as Record<string,number>;
}
