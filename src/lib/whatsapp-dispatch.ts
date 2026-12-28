import {recordIncident,recordIncidentCode} from "./incidents";
import {providerFailureCode} from "./incident-policy";
import {randomUUID} from "node:crypto";
import {Prisma} from "@prisma/client";
import {prisma} from "./prisma";
import {serializable} from "./booking-rules";
import {whatsappConfig} from "./whatsapp-config";
import {canReserve,cairoMonth,messageKey,templates,confirmationCanAutoSend,egyptPhone,productionTestAllowed,productionPermissionRetryAllowed,productionPermissionRetryKey,safeProviderSubcode,productionDiagnosticRetryAllowed,productionDiagnosticRetryKey} from "./whatsapp-policy";
import {resolveDraft} from "./whatsapp-draft";
import type {SessionPayload} from "./auth";
type Result={ok:boolean;message:string};
const no=(message:string):Result=>({ok:false,message});
type Dispatch={actorId:string;kind:string;id:string;phone:string;template:string;params:string[];lang:string;scope:string;expectedBody:string;consentSource:string};
export async function dispatchWhatsApp(c:ReturnType<typeof whatsappConfig>,v:Dispatch):Promise<Result>{
 const {actorId,kind,id,phone,template,params,lang,scope,expectedBody,consentSource}=v;
 if(c.mode==="off"||!productionTestAllowed(c.mode,c.testRecipient,v))return no("الإرسال غير مفعل لهذا الطلب.");
 const base="https://graph.facebook.com/"+c.version+"/",headers={Authorization:"Bearer "+c.accessToken};
 if(c.mode==="live"||c.mode==="production_test"){
  try{
   const query=new URLSearchParams({name:template,fields:"name,status,category,language,components",limit:"100"});
   const res=await fetch(base+c.wabaId+"/message_templates?"+query,{headers,cache:"no-store",signal:AbortSignal.timeout(8000)});
   if(!res.ok){const failure=await res.json().catch(()=>null) as {error?:{code?:unknown}}|null;await recordIncidentCode("whatsapp.template",providerFailureCode(res.status,failure?.error?.code));return no("تعذر التحقق من اعتماد القالب لدى Meta. لم يتم الإرسال.");}
   const data=await res.json() as {data?:{name:string;status:string;category:string;language:string;components?:{type:string;text?:string}[]}[]};
   const approved=Array.isArray(data.data)&&data.data.some(t=>t.name===template&&t.status==="APPROVED"&&t.category==="UTILITY"&&t.language===lang&&t.components?.length===1&&t.components[0].type==="BODY"&&t.components[0].text===expectedBody);
   if(!approved){await recordIncidentCode("whatsapp.template","provider_template");return no("القالب غير معتمد كرسالة خدمية بنفس النص. لم يتم الإرسال.");}
  }catch{await recordIncidentCode("whatsapp.template","provider_unavailable");return no("تعذر التحقق من القالب. لم يتم الإرسال.");}
 }
 const key=messageKey(kind,id,phone,params,scope),messageId=randomUUID(),month=cairoMonth();
 try{
  const reserved=await serializable(async tx=>{
   if(kind==="booking_confirmed"){
    const b=await tx.booking.findUnique({where:{id},select:{status:true,customerPhone:true,archivedAt:true}});
    if(!b||b.status!=="confirmed"||b.archivedAt||egyptPhone(b.customerPhone)!==phone)return "stale";
   }
   if(await tx.whatsAppOptOut.findUnique({where:{phone}}))return "optout";
   if(kind==="booking_confirmed"&&await tx.whatsAppMessage.findFirst({where:{kind,sourceId:id},select:{id:true}}))return "duplicate";
   const previous=await tx.whatsAppMessage.findUnique({where:{dedupeKey:key},select:{status:true,errorCode:true,recipient:true,templateName:true,metaId:true}});
   let reservationKey=key;
   if(c.mode==="production_test"&&c.productionDiagnosticRetry){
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
   if(!canReserve(sum._sum.estimatedMicros??0,c.rate))return "cap";
   await tx.whatsAppMessage.create({data:{id:messageId,dedupeKey:reservationKey,actorId,kind,sourceId:id,recipient:phone,templateName:template,status:"reserved",estimatedMicros:c.rate,month,consentSource}});
   return "ok";
  });
  if(reserved==="stale")return no("الحجز أو رقم المستلم اتغير. لم يتم الإرسال.");
  if(reserved==="optout")return no("العميل أوقف رسائل واتساب.");
  if(reserved==="duplicate")return no("تم تسجيل محاولة سابقة لنفس الرسالة. راجع سجل الإرسال.");
  if(reserved==="cap")return no("تم الوصول للسقف الشهري التقديري. لم يتم الإرسال.");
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
  else if(res.status>=400&&res.status<500){status="rejected";errorCode=typeof data.error?.code==="number"?String(data.error.code):String(res.status);providerSubcode=safeProviderSubcode(data.error?.error_subcode);}
 }catch{/* ambiguous results are never retried automatically */}
 try{await prisma.whatsAppMessage.updateMany({where:{id:messageId,status:"reserved"},data:{status,metaId,errorCode:c.mode==="production_test"&&errorCode&&providerSubcode?errorCode+"/"+providerSubcode:errorCode}});}catch(error){await recordIncident("whatsapp.send",error);return no("تم تسجيل المحاولة لكن تعذر تحديث النتيجة. لا تعد الإرسال.");}

 if(status!=="accepted")await recordIncidentCode("whatsapp.send",status==="rejected"?providerFailureCode(providerStatus,errorCode):"delivery_unknown");
 return status==="accepted"?{ok:true,message:"استلم واتساب طلب الإرسال. راجع حالة التسليم في السجل."}:no(status==="rejected"?(errorCode==="190"?"رمز الوصول لدى Meta غير صالح أو منتهي. جدده قبل إعادة الاختبار.":"رفض Meta الطلب. راجع رمز الخطأ في السجل."):"النتيجة غير مؤكدة. لا تعد الإرسال حتى مراجعة السجل.");
}
export async function autoBookingConfirmation(user:SessionPayload,bookingId:string):Promise<string>{
 const c=whatsappConfig();
 if(!confirmationCanAutoSend(c.mode,c.automatic,true,true))return "disabled";
 try{
  const consent=await prisma.booking.findUnique({where:{id:bookingId},select:{whatsappConsentAt:true,whatsappConsentSource:true,status:true,customerPhone:true}});
  if(!consent?.whatsappConsentAt||!consent.whatsappConsentSource||consent.status!=="confirmed")return "no_consent";
  const d=await resolveDraft(user,"booking_confirmed",bookingId);
  if(!d||egyptPhone(consent.customerPhone)!==d.recipient)return "unavailable";
  const result=await dispatchWhatsApp(c,{actorId:user.id,kind:d.kind,id:d.id,phone:d.recipient,template:templates.booking_confirmed.name,params:d.params,lang:"ar",scope:"",expectedBody:templates.booking_confirmed.body,consentSource:consent.whatsappConsentSource});
  if(result.ok)return "accepted";
  // Log a safe reason without customer details or provider response, including pre-send skips.
  await prisma.bookingAudit.create({data:{bookingId,actorId:user.id,event:"whatsapp.confirmation_not_sent",previousStatus:"confirmed",details:{reason:result.message}}});
  return "not_sent";
 }catch(error){
  await recordIncident("whatsapp.confirmation",error);
  try{await prisma.bookingAudit.create({data:{bookingId,actorId:user.id,event:"whatsapp.confirmation_not_sent",previousStatus:"confirmed",details:{reason:"internal_error"}}});}catch{}
  return "not_sent";
 }
}
