"use server";
import {revalidatePath} from "next/cache";
import {getCurrentUser} from "./session";
import {prisma} from "./prisma";
import {whatsappConfig} from "./whatsapp-config";
import {resolveDraft,canMessage} from "./whatsapp-draft";
import {templates,egyptPhone,cairoMonth,productionTestParams,messageBody} from "./whatsapp-policy";

import {dispatchWhatsApp} from "./whatsapp-dispatch";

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
 }else if(c.mode==="production_test"){
  if(!u.isOwner||input.kind!=="test"||input.consentSource!=="test_owner"||!c.testRecipient||egyptPhone(input.recipient)!==c.testRecipient||input.body!==messageBody("booking_confirmed",productionTestParams))return no("التجربة الفعلية للمالك فقط وعلى الرقم والنص المحددين.");
  phone=c.testRecipient;template=templates.booking_confirmed.name;params=[...productionTestParams];lang="ar";kind="production_test";id="one-time";scope="";expectedBody=templates.booking_confirmed.body;
 }else{
  const d=await resolveDraft(u,input.kind,input.id);
  if(!d||input.body!==d.body||input.revision!==d.revision||input.consentSource==="test_owner")return no("تغيرت البيانات أو لم تعد متاحة. أعد تحميل الصفحة.");
  const to=egyptPhone(input.recipient);
  if(!to||(d.kind!=="quotation"&&to!==d.recipient))return no("رقم المستلم غير مطابق أو غير مصري.");
  phone=to;template=templates[d.kind].name;expectedBody=templates[d.kind].body;params=d.params;lang="ar";kind=d.kind;id=d.id;
  scope=kind==="booking_reminder"?new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo"}).format(new Date()):"";
 }
 const result=await dispatchWhatsApp(c,{actorId:u.id,kind,id,phone,template,params,lang,scope,expectedBody,consentSource:input.consentSource});
 revalidatePath("/admin/whatsapp");return result;
}
export async function suppressWhatsApp(value:string):Promise<Result>{
 const u=await getCurrentUser();if(!u||!canMessage(u))return no("غير مصرح.");
 const phone=egyptPhone(value);if(!phone)return no("رقم مصري غير صحيح.");
 await prisma.whatsAppOptOut.upsert({where:{phone},create:{phone},update:{}});revalidatePath("/admin/whatsapp");
 return {ok:true,message:"تم إيقاف رسائل الواتساب لهذا الرقم."};
}
