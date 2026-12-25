import type {Prisma} from "@prisma/client";
import {z} from "zod";
import {recordId,day,time,phone,bookingConflict,isFutureBookingSlot} from "./booking-rules";
import {currentCancellationHours} from "./cancellation-policy";
import {isHoursPackage} from "./types";
export const short=z.string().trim().max(100),version=z.number().int().min(0),date=day.or(z.literal(""));
export const lead=z.object({phone:z.string().regex(/^[+0-9 ()-]{1,30}$/),owner:short,source:short,follow:date,note:z.string().trim().max(1500),version});
export const job=z.object({booking:recordId,editor:short,reels:z.coerce.number().int().min(0).max(999),episodes:z.coerce.number().int().min(0).max(999),stage:z.enum(["received","editing","review","changes","delivered"]),due:date,version});

export const quoteConversion=z.object({id:recordId,setId:recordId,categoryId:recordId,hours:z.coerce.number().int().min(1).max(24),phone,date:day,start:time});
export async function saveLeadInTransaction(tx:Prisma.TransactionClient,input:z.infer<typeof lead>){
 const {version,...v}=input;
 if(!await tx.booking.findFirst({where:{customerPhone:v.phone},select:{id:true}})&&!await tx.hoursWallet.findFirst({where:{customerPhone:v.phone},select:{id:true}}))throw Error("Unknown client");
 if(!version)await tx.studioLead.create({data:{...v,version:1}});
 else await tx.studioLead.update({where:{phone:v.phone,version},data:{...v,version:version+1}});
}
export async function saveJobInTransaction(tx:Prisma.TransactionClient,input:z.infer<typeof job>,actorId:string){
 const {version,...v}=input;
 if(v.reels+v.episodes<1)throw Error("Empty job");
  const booking=await tx.booking.findUnique({where:{id:v.booking},select:{status:true,archivedAt:true}});
  if(booking?.status!=="confirmed"||booking.archivedAt)throw Error("Not confirmed");
  if(!version)await tx.studioEdit.create({data:{...v,version:1}});
  else await tx.studioEdit.update({where:{booking:v.booking,version},data:{...v,version:version+1}});
  await tx.bookingAudit.create({data:{bookingId:v.booking,event:"editing."+v.stage,actorId,details:{reels:v.reels,episodes:v.episodes}}});

}
export async function convertQuoteInTransaction(tx:Prisma.TransactionClient,v:z.infer<typeof quoteConversion>,actorId:string){
 const q=await tx.quotation.findUnique({where:{id:v.id}});
 if(!q||q.status!=="accepted"||q.walletServiceKey||!isFutureBookingSlot(v.date,v.start))return "راجع صلاحية العرض والميعاد";
 if(await tx.studioQuote.findUnique({where:{quote:v.id}}))return "العرض مرتبط بحجز بالفعل";
 const cat=await tx.pricingCategory.findFirst({where:{id:v.categoryId,isActive:true}});
 if(!cat||isHoursPackage(cat.key,v.hours)||!await tx.set.findFirst({where:{id:v.setId,isActive:true}}))return "اختار خدمة ولوكيشن متاحين";
 const conflict=await bookingConflict(tx,v.setId,v.date,v.start,v.hours);
 if(conflict)return conflict;
 const b=await tx.booking.create({data:{date:new Date(v.date),startTime:v.start,setId:v.setId,categoryId:v.categoryId,tierHours:v.hours,customerName:q.client,customerPhone:v.phone,customerEmail:"no-email@vockstudio.com",price:q.total/100,depositAmount:q.deposit/100,cancellationHours:await currentCancellationHours(tx),status:q.deposit?"pending_deposit":"pending_verification",notes:q.reference+" · "+q.project}});
 await tx.studioQuote.create({data:{quote:q.id,booking:b.id}});
 await tx.bookingAudit.create({data:{bookingId:b.id,actorId,event:"booking.from_quote",details:{reference:q.reference}}});
 return "تم إنشاء الطلب. أكّد الحجز من لوحة الحجوزات بعد المراجعة";

}


export async function readActiveEditingBoard(tx:Prisma.TransactionClient){
 const rows=await tx.$queryRaw<{booking:string;editor:string;reels:number;episodes:number;due:string;stage:string;version:number;id:string;customerPhone:string;customerName:string;status:string}[]>`SELECT e.*,b.id,b."customerPhone",b."customerName",b.status FROM public."StudioEdit" e JOIN public."Booking" b ON b.id=e.booking WHERE b.status='confirmed' AND b."archivedAt" IS NULL ORDER BY e.due,e.booking`;
 return rows.map(({id,customerPhone,customerName,status,...r})=>({...r,client:{id,customerPhone,customerName,status}}));
}
