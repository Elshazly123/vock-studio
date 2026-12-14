import {prisma} from "./prisma";
import {conversionId,CONVERSION_RETENTION_DAYS} from "./conversion-policy";

// A conversion is linked only after the real public booking has succeeded.
// Analytics must never block or roll back a booking.
export async function linkConversionBooking(bookingId:string,visitId:unknown){
 if(typeof visitId!=="string"||!conversionId.test(visitId))return;
 try{
  await prisma.$executeRaw`
   INSERT INTO public."ConversionBooking" ("bookingId","visitId")
   SELECT b.id,v.id FROM public."Booking" b CROSS JOIN public."ConversionVisit" v
   WHERE b.id=${bookingId} AND v.id=${visitId} AND b."createdAt">=v."createdAt"
   AND b."createdAt"<v."createdAt"+interval '1 day'
   ON CONFLICT ("bookingId") DO NOTHING
  `;
 }catch{console.warn("conversion.link.unavailable");}
}
export async function pruneConversionVisits(){
 const cutoff=new Date(Date.now()-CONVERSION_RETENTION_DAYS*86400000);
 await prisma.$executeRaw`DELETE FROM public."ConversionVisit" WHERE id IN
  (SELECT id FROM public."ConversionVisit" WHERE "createdAt"<${cutoff} ORDER BY "createdAt" LIMIT 250)`.catch(()=>{});
}
