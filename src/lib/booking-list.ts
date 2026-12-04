import {prisma} from "./prisma";
import type {Prisma} from "@prisma/client";
export const PAGE_SIZE=50;
export async function queryBookingPage(page:number,search:string,status:string){
 const where:Prisma.BookingWhereInput={...(status?{status}:{}),...(search?{OR:[{customerName:{contains:search,mode:"insensitive"}},{customerPhone:{contains:search}}]}:{})};
 const [total,rows]=await Promise.all([prisma.booking.count({where}),prisma.booking.findMany({where,skip:(page-1)*PAGE_SIZE,take:PAGE_SIZE,orderBy:[{date:"desc"},{startTime:"desc"},{id:"desc"}],select:{id:true,customerName:true,customerPhone:true,date:true,startTime:true,depositAmount:true,status:true,tierHours:true,createdAt:true,set:{select:{name:true}},category:{select:{label:true}}}})]);
 // Fetch proof presence only, not the base64 bytes.
 const proofs=rows.length?await prisma.$queryRaw<{id:string}[]>`SELECT id FROM public."Booking" WHERE id=ANY(${rows.map(r=>r.id)}::text[]) AND "paymentProofUrl" IS NOT NULL`:[];
 const ids=new Set(proofs.map(p=>p.id));
 return {total,page,pageSize:PAGE_SIZE,rows:rows.map(row=>({...row,date:row.date.toISOString(),createdAt:row.createdAt.toISOString(),paymentProofUrl:ids.has(row.id)?"/admin/receipts/"+row.id:null}))};
}
