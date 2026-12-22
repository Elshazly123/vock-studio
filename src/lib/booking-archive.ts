import type {Prisma} from "@prisma/client";
import {z} from "zod";
import {recordId} from "./booking-rules";
export const bookingArchiveInput=z.object({id:recordId,archive:z.boolean()});
export async function setBookingArchiveInTransaction(tx:Prisma.TransactionClient,input:z.infer<typeof bookingArchiveInput>,actor:{id:string;isOwner:boolean}):Promise<{ok:true}|{error:string}>{
 if(!actor.isOwner)return {error:"صاحب الحساب فقط يمكنه مسح الحجوزات أو استعادتها"};
 const booking=await tx.booking.findUnique({where:{id:input.id},select:{status:true,archivedAt:true}});
 if(!booking||booking.status!=="cancelled")return {error:"المسح متاح للحجوزات الملغية فقط"};
 if(Boolean(booking.archivedAt)===input.archive)return {ok:true};
 const result=await tx.booking.updateMany({where:{id:input.id,status:"cancelled",archivedAt:booking.archivedAt},data:{archivedAt:input.archive?new Date():null}});
 if(result.count!==1)return {error:"حالة الحجز اتغيرت، حدّث الصفحة"};
 await tx.bookingAudit.create({data:{bookingId:input.id,actorId:actor.id,event:input.archive?"booking.archived":"booking.unarchived",previousStatus:"cancelled"}});
 return {ok:true};
}
