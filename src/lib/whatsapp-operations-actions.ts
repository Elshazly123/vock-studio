"use server";
import {getCurrentUser} from "./session";
import {whatsappConfig} from "./whatsapp-config";
import {checkTemplateHealth,reconcileExpiredJob} from "./whatsapp-operations";
import {recordId,serializable} from "./booking-rules";
import {revalidatePath} from "next/cache";
import {recordIncidentCode} from "./incidents";

export async function reviewMetaHealth(){
 const user=await getCurrentUser();
 if(!user?.isOwner)return {ok:false as const,message:"متاح لصاحب الحساب فقط."};
 // Preview never contacts production Meta, even if credentials are accidentally copied.
 const c=whatsappConfig();
 if(process.env.VERCEL_ENV!=="production"||process.env.WHATSAPP_COEXISTENCE_VERIFIED!=="yes")return {ok:false as const,message:"فحص Meta الحقيقي متاح في الإنتاج فقط بعد اعتماد الربط."};
 const rows=await checkTemplateHealth(c);
 if(rows.some(r=>r.state==="unavailable"))await recordIncidentCode("whatsapp.template",rows.some(r=>r.code==="190"||r.code==="401"||r.code==="403")?"provider_auth":"provider_unavailable");
 else if(rows.find(r=>r.kind==="booking_confirmed")?.state!=="ready")await recordIncidentCode("whatsapp.template","provider_template");
 return {ok:true as const,rows,checkedAt:new Date().toISOString()};
}
export async function reconcileWhatsAppJob(bookingId:string,approved:boolean){
 const user=await getCurrentUser();
 if(!user?.isOwner||approved!==true||!recordId.safeParse(bookingId).success)return {ok:false,message:"متاح لصاحب الحساب بعد المراجعة فقط."};
 try{
  const done=await serializable(async tx=>{
   const job=await tx.whatsAppJob.findUnique({where:{bookingId}});
   if(!job)return false;
   const ledger=await tx.whatsAppMessage.findFirst({where:{kind:"booking_confirmed",sourceId:bookingId},orderBy:{createdAt:"desc"},select:{status:true}});
   const resolution=reconcileExpiredJob(job,ledger?.status??null);
   if(!resolution)return false;
   const updated=await tx.whatsAppJob.updateMany({where:{bookingId,state:"processing",leaseId:job.leaseId,updatedAt:job.updatedAt},data:{...resolution,leaseId:null}});
   if(updated.count!==1)return false;
   await tx.accountAudit.create({data:{actorId:user.id,event:"whatsapp.lease_reconciled"}});
   return true;
  });
  if(!done)return {ok:false,message:"الطلب لم يعد معلقًا أو تغيّرت حالته. حدّث الصفحة."};
  revalidatePath("/admin/whatsapp");
  return {ok:true,message:"تمت تسوية الحالة بدون إرسال أو حجز تكلفة. راجع الطابور."};
 }catch{return {ok:false,message:"تعذرت التسوية. لم يتم طلب إرسال. حدّث السجل."};}
}
