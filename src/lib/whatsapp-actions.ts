"use server";
import {randomUUID} from "node:crypto";
import {Prisma} from "@prisma/client";
import {revalidatePath} from "next/cache";
import {getCurrentUser} from "./session";
import {prisma} from "./prisma";
import {serializable} from "./booking-rules";
import {whatsappConfig} from "./whatsapp-config";
import {resolveDraft,canMessage} from "./whatsapp-draft";
import {templates,egyptPhone,canReserve,cairoMonth,dedupeKey} from "./whatsapp-policy";

type Input={kind:string;id:string;recipient:string;body:string;revision:string;consent:boolean;consentSource:string};
type Result={ok:boolean;message:string};
const no=(message:string):Result=>({ok:false,message});
export async function sendWhatsApp(input:Input):Promise<Result>{
 const u=await getCurrentUser();if(!u||!canMessage(u))return no("غير مصرح بالإرسال.");
 const c=whatsappConfig();if(c.mode==="off")return no("الإرسال غير مفعل. يجب إكمال ربط Meta أولاً.");
 if(!input||input.consent!==true||!["customer_chat","booking_consent","recorded_permission","test_owner"].includes(input.consentSource))return no("يجب تأكيد موافقة المستلم.");
 let phone:string,template:string,params:string[],lang:string,kind:string,id:string,scope:string,expectedBody="";
 if(c.mode==="test"){
  if(!u.isOwner||input.kind!=="test"||input.consentSource!=="test_owner"||!c.testRecipient)return no("التجربة للمالك فقط وعلى رقم الاختبار المحدد.");
  phone=c.testRecipient;template="hello_world";params=[];lang="en_US";kind="test";id="test";scope=cairoMonth();
 }else{
  const d=await resolveDraft(u,input.kind,input.id);
  if(!d||input.body!==d.body||input.revision!==d.revision||input.consentSource==="test_owner")return no("تغيرت البيانات أو لم تعد متاحة. أعد تحميل الصفحة.");
  const to=egyptPhone(input.recipient);
  if(!to||(d.kind!=="quotation"&&to!==d.recipient))return no("رقم المستلم غير مطابق أو غير مصري.");
  phone=to;template=templates[d.kind].name;expectedBody=templates[d.kind].body;params=d.params;lang="ar";kind=d.kind;id=d.id;
  scope=kind==="booking_reminder"?new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo"}).format(new Date()):"";
 }
 const base="https://graph.facebook.com/"+c.version+"/",headers={Authorization:"Bearer "+c.accessToken};
 if(c.mode==="live"){
  try{
   const query=new URLSearchParams({name:template,fields:"name,status,category,language,components",limit:"100"});
   const res=await fetch(base+c.wabaId+"/message_templates?"+query,{headers,cache:"no-store",signal:AbortSignal.timeout(8000)});
   if(!res.ok)return no("تعذر التحقق من اعتماد القالب لدى Meta. لم يتم الإرسال.");
   const data=await res.json() as {data?:{name:string;status:string;category:string;language:string;components?:{type:string;text?:string}[]}[]};
   const approved=Array.isArray(data.data)&&data.data.some(t=>t.name===template&&t.status==="APPROVED"&&t.category==="UTILITY"&&t.language===lang&&t.components?.length===1&&t.components[0].type==="BODY"&&t.components[0].text===expectedBody);
   if(!approved)return no("القالب غير معتمد كرسالة خدمية بنفس النص. لم يتم الإرسال.");
  }catch{return no("تعذر التحقق من القالب. لم يتم الإرسال.");}
 }
 const key=dedupeKey(kind,id,phone,params,scope),messageId=randomUUID(),month=cairoMonth();
 try{
  const reserved=await serializable(async tx=>{
   if(await tx.whatsAppOptOut.findUnique({where:{phone}}))return "optout";
   if(await tx.whatsAppMessage.findUnique({where:{dedupeKey:key}}))return "duplicate";
   const sum=await tx.whatsAppMessage.aggregate({where:{month},_sum:{estimatedMicros:true}});
   if(!canReserve(sum._sum.estimatedMicros??0,c.rate))return "cap";
   await tx.whatsAppMessage.create({data:{id:messageId,dedupeKey:key,actorId:u.id,kind,sourceId:id,recipient:phone,templateName:template,status:"reserved",estimatedMicros:c.rate,month,consentSource:input.consentSource}});
   return "ok";
  });
  if(reserved==="optout")return no("العميل أوقف رسائل واتساب.");
  if(reserved==="duplicate")return no("تم تسجيل محاولة سابقة لنفس الرسالة. راجع سجل الإرسال.");
  if(reserved==="cap")return no("تم الوصول للسقف الشهري التقديري. لم يتم الإرسال.");
 }catch(error){
  if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")return no("تم تسجيل محاولة سابقة لنفس الرسالة.");
  return no("تعذر حجز تكلفة الرسالة بأمان. لم يتم الإرسال.");
 }
 let status="unknown",metaId:string|undefined,errorCode:string|undefined;
 try{
  const res=await fetch(base+c.phoneId+"/messages",{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",recipient_type:"individual",to:phone,type:"template",biz_opaque_callback_data:messageId,template:{name:template,language:{code:lang},...(params.length?{components:[{type:"body",parameters:params.map(text=>({type:"text",text}))}]}:{})}}),signal:AbortSignal.timeout(10000),cache:"no-store"});
  const data=await res.json() as {messages?:{id?:string}[];error?:{code?:number}};
  if(res.ok&&typeof data.messages?.[0]?.id==="string"&&/^wamid\.[A-Za-z0-9_+=/-]{1,500}$/.test(data.messages[0].id)){status="accepted";metaId=data.messages[0].id;}
  else if(res.status>=400&&res.status<500){status="rejected";errorCode=typeof data.error?.code==="number"?String(data.error.code):String(res.status);}
 }catch{/* ambiguous results are never retried automatically */}
 try{await prisma.whatsAppMessage.updateMany({where:{id:messageId,status:"reserved"},data:{status,metaId,errorCode}});}catch{return no("تم تسجيل المحاولة لكن تعذر تحديث النتيجة. لا تعد الإرسال.");}
 revalidatePath("/admin/whatsapp");
 return status==="accepted"?{ok:true,message:"استلم واتساب طلب الإرسال. راجع حالة التسليم في السجل."}:no(status==="rejected"?"رفض Meta الطلب. راجع رمز الخطأ في السجل.":"النتيجة غير مؤكدة. لا تعد الإرسال حتى مراجعة السجل.");
}
export async function suppressWhatsApp(value:string):Promise<Result>{
 const u=await getCurrentUser();if(!u||!canMessage(u))return no("غير مصرح.");
 const phone=egyptPhone(value);if(!phone)return no("رقم مصري غير صحيح.");
 await prisma.whatsAppOptOut.upsert({where:{phone},create:{phone},update:{}});revalidatePath("/admin/whatsapp");
 return {ok:true,message:"تم إيقاف رسائل الواتساب لهذا الرقم."};
}
