import {recordIncident,recordIncidentCode} from "./incidents";
import {providerFailureCode} from "./incident-policy";
import {randomUUID} from "node:crypto";
import {Prisma} from "@prisma/client";
import {prisma} from "./prisma";
import {serializable} from "./booking-rules";
import {whatsappConfig} from "./whatsapp-config";
import {cairoMonth,messageKey,egyptPhone,productionTestAllowed,productionPermissionRetryAllowed,productionPermissionRetryKey,safeProviderSubcode,productionDiagnosticRetryAllowed,productionDiagnosticRetryKey} from "./whatsapp-policy";
import {WA_CONTROL_ID,boundConsent,budgetAllows,canReviewRetry,controlAllows} from "./whatsapp-manager-policy";
type Result={ok:boolean;message:string;reason?:string};
const no=(message:string,reason="provider"):Result=>({ok:false,message,reason});
type Dispatch={actorId:string;kind:string;id:string;phone:string;template:string;params:string[];lang:string;scope:string;expectedBody:string;consentSource:string;purpose?:"automatic"|"manual"|"retry";bookingRevision?:string;jobLease?:string;retryOf?:string};
export async function dispatchWhatsApp(c:ReturnType<typeof whatsappConfig>,v:Dispatch):Promise<Result>{
 const {actorId,kind,id,phone,template,params,lang,scope,expectedBody,consentSource}=v;
 if(c.mode==="off"||!productionTestAllowed(c.mode,c.testRecipient,v))return no("الإرسال غير مفعل لهذا الطلب.");
 if(c.mode==="live"){
  if(!v.purpose||kind==="quotation"||v.purpose!=="manual"&&kind!=="booking_confirmed"||v.purpose==="automatic"&&(!c.automatic||!v.jobLease)||v.purpose==="retry"&&!v.retryOf)return no("الإرسال غير مصرح لهذا الطلب.","paused");
  try{
   const [control,actor]=await Promise.all([prisma.whatsAppControl.findUnique({where:{id:WA_CONTROL_ID}}),prisma.teamMember.findUnique({where:{id:actorId},select:{isOwner:true,canBookings:true,canQuotations:true}})]);
   if(!actor||!(actor.isOwner||actor.canBookings)||v.purpose==="retry"&&!actor.isOwner||!controlAllows(control,v.purpose==="automatic",actor.isOwner))return no("الإرسال متوقف أو لا توجد صلاحية مناسبة.","paused");
  }catch{return no("تعذر التأكد من إعدادات الإرسال.","paused");}
 }
 const base="https://graph.facebook.com/"+c.version+"/",headers={Authorization:"Bearer "+c.accessToken};
 if(c.mode==="live"||c.mode==="production_test"){
  try{
   const query=new URLSearchParams({name:template,fields:"name,status,category,language,components",limit:"100"});
   const res=await fetch(base+c.wabaId+"/message_templates?"+query,{headers,cache:"no-store",signal:AbortSignal.timeout(8000)});
   if(!res.ok){const failure=await res.json().catch(()=>null) as {error?:{code?:unknown}}|null;await recordIncidentCode("whatsapp.template",providerFailureCode(res.status,failure?.error?.code));return no("تعذر التحقق من اعتماد القالب لدى Meta. لم يتم الإرسال.","template");}
   const data=await res.json() as {data?:{name:string;status:string;category:string;language:string;components?:{type:string;text?:string}[]}[]};
   const approved=Array.isArray(data.data)&&data.data.some(t=>t.name===template&&t.status==="APPROVED"&&t.category==="UTILITY"&&t.language===lang&&t.components?.length===1&&t.components[0].type==="BODY"&&t.components[0].text===expectedBody);
   if(!approved){await recordIncidentCode("whatsapp.template","provider_template");return no("القالب غير معتمد كرسالة خدمية بنفس النص. لم يتم الإرسال.","template");}
  }catch{await recordIncidentCode("whatsapp.template","provider_unavailable");return no("تعذر التحقق من القالب. لم يتم الإرسال.","template");}
 }
 const key=messageKey(kind,id,phone,params,scope),messageId=randomUUID(),month=cairoMonth();
 try{
  const reserved=await serializable(async tx=>{
   let limit=2_000_000;
   if(c.mode==="live"){
    const control=await tx.whatsAppControl.findUnique({where:{id:WA_CONTROL_ID}});
    const actor=await tx.teamMember.findUnique({where:{id:actorId},select:{isOwner:true,canBookings:true}});
    if(!actor||!(actor.isOwner||actor.canBookings)||v.purpose==="retry"&&!actor.isOwner||!controlAllows(control,v.purpose==="automatic",actor.isOwner))return "paused";
    limit=control!.monthlyLimitMicros;
    if(v.purpose==="automatic"){
     const job=await tx.whatsAppJob.findUnique({where:{bookingId:id},select:{state:true,leaseId:true,recipient:true}});
     if(job?.state!=="processing"||job.leaseId!==v.jobLease||job.recipient!==phone)return "stale";
    }
   }
   if(kind==="booking_confirmed"){
    const b=await tx.booking.findUnique({where:{id},select:{status:true,customerPhone:true,archivedAt:true,updatedAt:true,whatsappConsentAt:true,whatsappConsentPhone:true,whatsappConsentSource:true}});
    if(!b||b.status!=="confirmed"||b.archivedAt||egyptPhone(b.customerPhone)!==phone||b.updatedAt.toISOString()!==v.bookingRevision)return "stale";
    if(boundConsent(b)!==phone)return "consent";
   }
   if(await tx.whatsAppOptOut.findUnique({where:{phone}}))return "optout";
   if(kind==="booking_confirmed"&&v.purpose!=="retry"&&await tx.whatsAppMessage.findFirst({where:{kind,sourceId:id},select:{id:true}}))return "duplicate";
   const previous=await tx.whatsAppMessage.findUnique({where:{dedupeKey:key},select:{status:true,errorCode:true,recipient:true,templateName:true,metaId:true}});
   let reservationKey=key;
   if(c.mode==="live"&&v.purpose==="retry"){
    const original=await tx.whatsAppMessage.findUnique({where:{id:v.retryOf!},select:{id:true,kind:true,sourceId:true,recipient:true,templateName:true,status:true,errorCode:true,metaId:true,updatedAt:true,retryOf:true,dedupeKey:true}});
    if(!original||original.kind!==kind||original.sourceId!==id||original.dedupeKey!==key||original.recipient!==phone||original.templateName!==template||!canReviewRetry(original))return "duplicate";
    if(await tx.whatsAppMessage.findFirst({where:{kind,sourceId:id,NOT:{id:original.id}},select:{id:true}}))return "duplicate";
    reservationKey=messageKey("booking_confirmation_retry",id,"",[],"");
    if(await tx.whatsAppMessage.findUnique({where:{dedupeKey:reservationKey},select:{id:true}}))return "duplicate";
   }else if(c.mode==="production_test"&&c.productionDiagnosticRetry){
    const retry=await tx.whatsAppMessage.findUnique({where:{dedupeKey:productionPermissionRetryKey()},select:{status:true,errorCode:true,recipient:true,templateName:true,metaId:true}});
    if(!productionDiagnosticRetryAllowed(c.mode,c.productionDiagnosticRetry,previous,retry,phone,template))return "duplicate";
    reservationKey=productionDiagnosticRetryKey();
    if(await tx.whatsAppMessage.findUnique({where:{dedupeKey:reservationKey},select:{id:true}}))return "duplicate";
   }else if(c.mode==="production_test"&&c.productionPermissionRetry&&!previous)return "duplicate";
   else if(previous){
    // A distinct, budgeted retry is permitted only after an explicit permission
    // rejection of the same production probe, with the separate owner-reviewed gate.
    if(productionPermissionRetryAllowed(c.mode,c.productionPermissionRetry,previous,phone,template))reservationKey=productionPermissionRetryKey();
    else if(c.mode==="test"&&kind==="test"&&previous.status==="rejected"&&previous.errorCode==="190")reservationKey=messageKey(kind,id,phone,params,scope+":auth-retry");
    else return "duplicate";
    if(await tx.whatsAppMessage.findUnique({where:{dedupeKey:reservationKey},select:{id:true}}))return "duplicate";
   }
   const sum=await tx.whatsAppMessage.aggregate({where:{month},_sum:{estimatedMicros:true}});
   if(!budgetAllows(sum._sum.estimatedMicros??0,c.rate,limit))return "cap";
   await tx.whatsAppMessage.create({data:{id:messageId,dedupeKey:reservationKey,actorId,kind,sourceId:id,recipient:phone,templateName:template,status:"reserved",estimatedMicros:c.rate,month,consentSource,...(v.purpose==="retry"?{retryOf:v.retryOf}: {})}});
   return "ok";
  });
  if(reserved==="stale")return no("الحجز أو رقم المستلم اتغير. لم يتم الإرسال.","not_current");
  if(reserved==="optout")return no("العميل أوقف رسائل واتساب.","optout");
  if(reserved==="consent")return no("موافقة العميل غير مرتبطة بالرقم الحالي.","no_consent");
  if(reserved==="paused")return no("الإرسال متوقف أو لا توجد صلاحية مناسبة.","paused");
  if(reserved==="duplicate")return no("تم تسجيل محاولة سابقة لنفس الرسالة. راجع سجل الإرسال.","review");
  if(reserved==="cap")return no("تم الوصول للسقف الشهري التقديري. لم يتم الإرسال.","budget");
 }catch(error){
  if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")return no("تم تسجيل محاولة سابقة لنفس الرسالة.");
  await recordIncident("whatsapp.reserve",error);return no("تعذر حجز تكلفة الرسالة بأمان. لم يتم الإرسال.");
 }
 let status="unknown",metaId:string|undefined,errorCode:string|undefined,providerSubcode:string|undefined,providerStatus:number|undefined;
 try{
  const res=await fetch(base+c.phoneId+"/messages",{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",recipient_type:"individual",to:phone,type:"template",biz_opaque_callback_data:messageId,template:{name:template,language:{code:lang},...(params.length?{components:[{type:"body",parameters:params.map(text=>({type:"text",text}))}]}:{})}}),signal:AbortSignal.timeout(10000),cache:"no-store"});
  providerStatus=res.status;
  const data=await res.json() as {messages?:{id?:string}[];error?:{code?:number;error_subcode?:number}};
  if(res.ok&&typeof data.messages?.[0]?.id==="string"&&/^wamid\.[A-Za-z0-9_+=/-]{1,500}$/.test(data.messages[0].id)){status="accepted";metaId=data.messages[0].id;}
  else if(res.status>=400&&res.status<500){status="rejected";errorCode=safeProviderSubcode(data.error?.code)??String(res.status);providerSubcode=safeProviderSubcode(data.error?.error_subcode);}
 }catch{/* ambiguous results are never retried automatically */}
 try{await prisma.whatsAppMessage.updateMany({where:{id:messageId,status:"reserved"},data:{status,metaId,errorCode:errorCode&&providerSubcode?errorCode+"/"+providerSubcode:errorCode}});}catch(error){await recordIncident("whatsapp.send",error);return no("تم تسجيل المحاولة لكن تعذر تحديث النتيجة. لا تعد الإرسال.");}

 if(status!=="accepted")await recordIncidentCode("whatsapp.send",status==="rejected"?providerFailureCode(providerStatus,errorCode):"delivery_unknown");
 return status==="accepted"?{ok:true,message:"استلم واتساب طلب الإرسال. راجع حالة التسليم في السجل."}:no(status==="rejected"?(errorCode==="190"?"رمز الوصول لدى Meta غير صالح أو منتهي. جدده قبل إعادة الاختبار.":"رفض Meta الطلب. راجع رمز الخطأ في السجل."):"النتيجة غير مؤكدة. لا تعد الإرسال حتى مراجعة السجل.");
}
