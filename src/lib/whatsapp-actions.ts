"use server";
import {revalidatePath} from "next/cache";
import {getCurrentUser} from "./session";
import {prisma} from "./prisma";
import {whatsappConfig} from "./whatsapp-config";
import {resolveDraft,canMessage} from "./whatsapp-draft";
import {recordId,serializable} from "./booking-rules";
import {WA_CONTROL_ID,boundConsent,canReviewRetry,consentFields,controlAllows,jobIsFresh,validControl,type WhatsAppControl} from "./whatsapp-manager-policy";
import {drainConfirmationQueue,processConfirmationJob} from "./whatsapp-queue";
import {after} from "next/server";
import {templates,egyptPhone,cairoMonth,productionTestParams,messageBody} from "./whatsapp-policy";

import {dispatchWhatsApp} from "./whatsapp-dispatch";

type Input={kind:string;id:string;recipient:string;body:string;revision:string;consent:boolean;consentSource:string};
type Result={ok:boolean;message:string};
const no=(message:string):Result=>({ok:false,message});
export async function sendWhatsApp(input:Input):Promise<Result>{
 const u=await getCurrentUser();if(!u||!canMessage(u))return no("غير مصرح بالإرسال.");
 const c=whatsappConfig();if(c.mode==="off")return no("الإرسال غير مفعل. يجب إكمال ربط Meta أولاً.");
 if(!input||input.consent!==true||!["customer_chat","booking_consent","recorded_permission","test_owner"].includes(input.consentSource))return no("يجب تأكيد موافقة المستلم.");
 let phone:string,template:string,params:string[],lang:string,kind:string,id:string,scope:string,expectedBody="",bookingRevision:string|undefined;
 if(c.mode==="test"){
  if(!u.isOwner||input.kind!=="test"||input.consentSource!=="test_owner"||!c.testRecipient)return no("التجربة للمالك فقط وعلى رقم الاختبار المحدد.");
  phone=c.testRecipient;template="hello_world";params=[];lang="en_US";kind="test";id="test";scope=cairoMonth();
 }else if(c.mode==="production_test"){
  if(!u.isOwner||input.kind!=="test"||input.consentSource!=="test_owner"||!c.testRecipient||egyptPhone(input.recipient)!==c.testRecipient||input.body!==messageBody("booking_confirmed",productionTestParams))return no("التجربة الفعلية للمالك فقط وعلى الرقم والنص المحددين.");
  phone=c.testRecipient;template=templates.booking_confirmed.name;params=[...productionTestParams];lang="ar";kind="production_test";id="one-time";scope="";expectedBody=templates.booking_confirmed.body;
 }else{
  const control=await prisma.whatsAppControl.findUnique({where:{id:WA_CONTROL_ID}});
  if(!controlAllows(control,false,u.isOwner))return no("الإرسال اليدوي متوقف أو غير مسموح لهذا الحساب.");
  let d=await resolveDraft(u,input.kind,input.id);
  if(!d||input.body!==d.body||input.revision!==d.revision||input.consentSource==="test_owner")return no("تغيرت البيانات أو لم تعد متاحة. أعد تحميل الصفحة.");
  // Quotation records do not contain a verified recipient number yet.
  if(d.kind==="quotation")return no("إرسال رابط العرض المباشر متوقف إلى حين ربط رقم موثّق بعرض السعر.");
  const to=egyptPhone(input.recipient);
  if(!to||to!==d.recipient)return no("رقم المستلم غير مطابق أو غير مصري.");
  if(d.kind==="booking_confirmed"){
   const snapshot=d;
   const verified=await serializable(async tx=>{
    const b=await tx.booking.findUnique({where:{id:snapshot.id},select:{status:true,archivedAt:true,updatedAt:true,customerPhone:true,whatsappConsentPhone:true,whatsappConsentAt:true,whatsappConsentSource:true}});
    if(!b||b.status!=="confirmed"||b.archivedAt||b.updatedAt.toISOString()!==snapshot.revision||egyptPhone(b.customerPhone)!==to)return false;
    if(boundConsent(b)===to)return true;
    // The authenticated employee has explicitly attested consent for this exact recipient.
    await tx.booking.update({where:{id:snapshot.id},data:consentFields(true,to,"staff_verified"),select:{id:true}});
    await tx.bookingAudit.create({data:{bookingId:snapshot.id,actorId:u.id,event:"whatsapp.consent_verified",previousStatus:"confirmed",details:{source:input.consentSource}}});
    return true;
   });
   if(!verified)return no("بيانات الحجز اتغيرت. راجع الموافقة مرة أخرى.");
   d=await resolveDraft(u,input.kind,input.id);
   if(!d||d.body!==snapshot.body||d.recipient!==to)return no("بيانات التأكيد اتغيرت. راجع الرسالة الجديدة.");
   bookingRevision=d.revision;
  }
  phone=to;template=templates[d.kind].name;expectedBody=templates[d.kind].body;params=d.params;lang="ar";kind=d.kind;id=d.id;
  scope=kind==="booking_reminder"?new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo"}).format(new Date()):"";
 }
 const result=await dispatchWhatsApp(c,{actorId:u.id,kind,id,phone,template,params,lang,scope,expectedBody,consentSource:input.consentSource,...(c.mode==="live"?{purpose:"manual" as const,bookingRevision}:{})});
 revalidatePath("/admin/whatsapp");return result;
}
export async function suppressWhatsApp(value:string):Promise<Result>{
 const u=await getCurrentUser();if(!u||!canMessage(u))return no("غير مصرح.");
 const phone=egyptPhone(value);if(!phone)return no("رقم مصري غير صحيح.");
 await prisma.whatsAppOptOut.upsert({where:{phone},create:{phone},update:{}});revalidatePath("/admin/whatsapp");
 return {ok:true,message:"تم إيقاف رسائل الواتساب لهذا الرقم."};
}



export async function saveWhatsAppControl(value:WhatsAppControl):Promise<Result>{
 const u=await getCurrentUser();if(!u?.isOwner)return no("متاح لصاحب الحساب فقط.");
 if(!validControl(value))return no("راجع الإعدادات. الحد الأقصى للموقع 2 دولار شهريًا.");
 const c=whatsappConfig();
 if(c.mode!=="live"&&(!value.paused||value.automatic||value.manual||value.staffManual)||value.automatic&&!c.automatic)return no("التفعيل الرسمي غير متاح حاليًا. اختار الإيقاف.");
 const data={paused:value.paused,automatic:value.automatic,manual:value.manual,staffManual:value.staffManual,monthlyLimitMicros:value.monthlyLimitMicros,updatedBy:u.id};
 try{
  await serializable(async tx=>{
   await tx.whatsAppControl.upsert({where:{id:WA_CONTROL_ID},create:{id:WA_CONTROL_ID,...data},update:data});
   await tx.accountAudit.create({data:{actorId:u.id,event:value.paused?"whatsapp.control_paused":"whatsapp.control_updated"}});
  });
  revalidatePath("/admin/whatsapp");return {ok:true,message:"تم حفظ إعدادات واتساب."};
 }catch{return no("تعذر حفظ الإعدادات.");}
}

export async function drainWhatsAppQueue(approved:boolean):Promise<Result>{
 const u=await getCurrentUser();if(!u?.isOwner||approved!==true)return no("متاح لصاحب الحساب بعد المراجعة فقط.");
 const c=whatsappConfig();if(c.mode!=="live"||!c.automatic)return no("الإرسال التلقائي متوقف.");
 if(!controlAllows(await prisma.whatsAppControl.findUnique({where:{id:WA_CONTROL_ID}}),true,false))return no("الإرسال التلقائي متوقف.");
 after(async()=>{await drainConfirmationQueue(3);});
 revalidatePath("/admin/whatsapp");return {ok:true,message:"تم طلب مراجعة حتى 3 طلبات. حدّث السجل بعد لحظات."};
}

export async function recoverUnreservedConfirmation(bookingId:string,approved:boolean):Promise<Result>{
 const u=await getCurrentUser();if(!u?.isOwner||approved!==true||!recordId.safeParse(bookingId).success)return no("متاح لصاحب الحساب بعد مراجعة الطلب.");
 const c=whatsappConfig();if(c.mode!=="live"||!c.automatic)return no("الإرسال التلقائي متوقف.");
 const ready=await serializable(async tx=>{
  const control=await tx.whatsAppControl.findUnique({where:{id:WA_CONTROL_ID}});
  if(!controlAllows(control,true,false))return false;
  const job=await tx.whatsAppJob.findUnique({where:{bookingId}});
  if(!job||job.state!=="review"||!jobIsFresh(job.createdAt)||await tx.whatsAppMessage.findFirst({where:{kind:"booking_confirmed",sourceId:bookingId},select:{id:true}}))return false;
  const b=await tx.booking.findUnique({where:{id:bookingId},select:{status:true,archivedAt:true,customerPhone:true,whatsappConsentPhone:true,whatsappConsentAt:true,whatsappConsentSource:true}});
  if(!b||b.status!=="confirmed"||b.archivedAt||!job.recipient||boundConsent(b)!==job.recipient||await tx.whatsAppOptOut.findUnique({where:{phone:job.recipient}}))return false;
  const updated=await tx.whatsAppJob.updateMany({where:{bookingId,state:"review",updatedAt:job.updatedAt},data:{state:"queued",reason:null,leaseId:null}});
  return updated.count===1;
 });
 if(!ready)return no("لا يمكن إعادة المعالجة بأمان. راجع حالة الحجز وسجل الإرسال.");
 after(()=>processConfirmationJob(bookingId).then(()=>undefined));
 revalidatePath("/admin/whatsapp");return {ok:true,message:"تمت إعادة الطلب غير المحجوز إلى قائمة الإرسال."};
}

export async function retryWhatsAppConfirmation(messageId:string,approved:boolean):Promise<Result>{
 const u=await getCurrentUser();if(!u?.isOwner||approved!==true||!/^[a-f0-9-]{36}$/.test(messageId))return no("متاح لصاحب الحساب بعد مراجعة الخطأ.");
 const c=whatsappConfig();if(c.mode!=="live")return no("الربط غير مفعّل للإرسال.");
 const failed=await prisma.whatsAppMessage.findUnique({where:{id:messageId},select:{id:true,kind:true,sourceId:true,recipient:true,status:true,errorCode:true,metaId:true,retryOf:true,updatedAt:true}});
 if(!failed||failed.kind!=="booking_confirmed"||!canReviewRetry(failed))return no("نتيجة الرسالة غير مؤهلة لإعادة المحاولة.");
 const d=await resolveDraft(u,"booking_confirmed",failed.sourceId);
 if(!d||d.recipient!==failed.recipient)return no("الحجز أو رقم العميل اتغير.");
 const result=await dispatchWhatsApp(c,{actorId:u.id,kind:d.kind,id:d.id,phone:d.recipient,template:templates.booking_confirmed.name,params:d.params,lang:"ar",scope:"",expectedBody:templates.booking_confirmed.body,consentSource:"staff_verified",purpose:"retry",bookingRevision:d.revision,retryOf:failed.id});
 revalidatePath("/admin/whatsapp");return result;
}
