import {egyptPhone,canReserve,monthlyCap} from "./whatsapp-policy";

// The environment remains a hard gate; the database control is an additional fail-closed gate.
export const WA_CONTROL_ID="main";
export const defaultWhatsAppControl={paused:true,automatic:false,manual:false,staffManual:false,monthlyLimitMicros:monthlyCap} as const;
export const jobMaxAgeMs=24*60*60*1000;
export const jobLeaseMs=3*60*1000;
export const retryDelayMs=5*60*1000;
export type WhatsAppControl={paused:boolean;automatic:boolean;manual:boolean;staffManual:boolean;monthlyLimitMicros:number};
export function validControl(value:unknown):value is WhatsAppControl{
 if(!value||typeof value!=="object")return false;
 const c=value as WhatsAppControl;
 return [c.paused,c.automatic,c.manual,c.staffManual].every(v=>typeof v==="boolean")&&Number.isSafeInteger(c.monthlyLimitMicros)&&c.monthlyLimitMicros>=0&&c.monthlyLimitMicros<=monthlyCap&&(!c.staffManual||c.manual);
}
export function controlAllows(c:WhatsAppControl|null|undefined,automatic:boolean,isOwner:boolean){
 return !!c&&validControl(c)&&!c.paused&&(automatic?c.automatic:c.manual&&(isOwner||c.staffManual));
}
export function budgetAllows(total:number,cost:number,limit:number){
 return canReserve(total,cost)&&Number.isSafeInteger(limit)&&limit>=0&&limit<=monthlyCap&&total+cost<=limit;
}
export function consentFields(checked:boolean,phone:unknown,source:"customer_booking"|"staff_verified",now=new Date()){
 const normalized=egyptPhone(phone);
 return checked&&normalized?{whatsappConsentAt:now,whatsappConsentSource:source,whatsappConsentPhone:normalized}:{};
}
export function boundConsent(b:{customerPhone:string;whatsappConsentPhone:string|null;whatsappConsentAt:Date|null;whatsappConsentSource:string|null}){
 const to=egyptPhone(b.customerPhone);
 return to&&b.whatsappConsentPhone===to&&b.whatsappConsentAt&&["customer_booking","staff_verified"].includes(b.whatsappConsentSource??"")?to:null;
}
export const queueReasonLabels:Record<string,string>={
 no_consent:"لا توجد موافقة مرتبطة بالرقم",optout:"العميل أوقف الرسائل",not_current:"الحجز أو الرقم تغيّر",
 paused:"الإرسال متوقف",expired:"انتهت صلاحية طلب الإرسال",actor:"صلاحية الموظف تغيّرت",
 unavailable:"تعذر تجهيز بيانات التأكيد",review:"راجع حالة الإرسال قبل أي محاولة",provider:"راجع سجل الإرسال أو إعدادات Meta",
 budget:"الميزانية لا تكفي",lease:"انتهت مهلة المعالجة",template:"القالب غير متاح"
};
export function safeErrorExplanation(raw:string|null|undefined){
 if(!raw)return "لم يصل كود سبب الفشل. راجع Meta قبل إعادة الإرسال.";
 const code=raw.split("/")[0];
 const explanations:Record<string,string>={"10":"صلاحية الإرسال غير متاحة.","190":"رمز الوصول غير صالح أو انتهت صلاحيته.","131005":"تم رفض الوصول.","131016":"خدمة Meta غير متاحة مؤقتًا.","130429":"تم تجاوز معدل إرسال الطلبات.","131026":"تعذر تسليم الرسالة؛ راجع رقم المستلم وحسابه.","131042":"راجع إعدادات الدفع والأهلية لدى Meta.","131047":"نوع الرسالة أو نافذة المحادثة غير مناسب.","131049":"Meta لم تسمح بتسليم الرسالة.","132000":"عدد متغيرات القالب غير مطابق.","132001":"القالب غير متاح أو غير معتمد.","132015":"القالب متوقف مؤقتًا.","132016":"القالب معطل."};
 return explanations[code]??"رفض أو فشل من Meta. راجع الكود قبل أي إعادة إرسال.";
}
// Conservative allowlist: only known transient, definite failures. Never retry ambiguous or unknown outcomes.
export function canReviewRetry(row:{status:string;errorCode:string|null;metaId:string|null;retryOf?:string|null;updatedAt:Date},now=new Date()){
 const code=row.errorCode?.split("/")[0];
 return !row.retryOf&&["130429","131016"].includes(code??"")&&now.getTime()-row.updatedAt.getTime()>=retryDelayMs&&now.getTime()-row.updatedAt.getTime()<jobMaxAgeMs&&
  (row.status==="failed"&&!!row.metaId||row.status==="rejected"&&!row.metaId);
}
export function canRecoverLease(state:string,updatedAt:Date,hasLedger:boolean,now=new Date()){
 return state==="processing"&&!hasLedger&&now.getTime()-updatedAt.getTime()>=jobLeaseMs;
}
export function jobIsFresh(createdAt:Date,now=new Date()){
 const age=now.getTime()-createdAt.getTime();
 return Number.isFinite(age)&&age>=0&&age<jobMaxAgeMs;
}
export function presentationStatus(message:string|undefined,job:string|undefined,consent:boolean,bookingStatus:string){
 if(message)return message;
 if(job)return job;
 if(bookingStatus!=="confirmed")return "not_confirmed";
 return consent?"not_queued":"no_consent";
}
export const managerStatusLabels:Record<string,string>={queued:"في انتظار الإرسال",processing:"جارٍ المعالجة",submitted:"استلمته Meta",review:"يحتاج مراجعة",skipped:"لم يتم الإرسال",not_queued:"لم يُجدول",no_consent:"لا توجد موافقة",not_confirmed:"غير مؤكد"};
