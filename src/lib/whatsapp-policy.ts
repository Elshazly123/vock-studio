import {createHash,createHmac,timingSafeEqual} from "node:crypto";

export const monthlyCap=2_000_000;
export const utilityRateFloor=3600;
export const templates={
 booking_confirmed:{name:"vock_booking_invoice_ar_v2",label:"تأكيد الحجز — ملخص الفاتورة",body:"تم تأكيد حجزك في VOCK Studio.\nرقم الحجز: {{1}}\nالعميل: {{2}}\nالخدمة: {{3}}\nالسيت: {{4}}\nالتاريخ: {{5}}\nوقت البداية: {{6}}\nالمدة: {{7}}\nإجمالي الحجز: {{8}} جنيه\nالعربون المطلوب: {{9}} جنيه\nالمدفوع المسجل: {{10}} جنيه\nالمتبقي المستحق: {{11}} جنيه\nشكراً لاختيارك VOCK Studio."},
 booking_reminder:{name:"vock_booking_reminder_ar",label:"تذكير بالحجز",body:"أهلاً {{1}}، تذكير بحجزك في VOCK Studio يوم {{2}} الساعة {{3}} لمدة {{4}} ساعة. في انتظارك."},
 booking_cancelled:{name:"vock_booking_cancelled_ar",label:"إلغاء الحجز",body:"أهلاً {{1}}، تم إلغاء حجزك في VOCK Studio يوم {{2}} الساعة {{3}}. شكراً لك."},
 quotation:{name:"vock_requested_quote_ar",label:"عرض السعر المطلوب",body:"أهلاً {{1}}، عرض السعر رقم {{2}} الذي طلبته من VOCK Studio متاح على https://vockstudio.com/quote/{{3}}."},
 editing_update:{name:"vock_editing_update_ar",label:"متابعة المونتاج",body:"أهلاً {{1}}، تحديث بخصوص طلب المونتاج الخاص بك في VOCK Studio: {{2}}. الموعد المحدد: {{3}}."},
 wallet_balance:{name:"vock_wallet_balance_ar",label:"رصيد الساعات",body:"أهلاً {{1}}، رصيد ساعاتك المتبقي لدى VOCK Studio هو {{2}} ساعة، صالح حتى {{3}}. شكراً لك."},
} as const;
// A one-time owner test uses the approved invoice template but no booking or customer data.
export const productionTestParams=Object.freeze(["TEST - لا يوجد حجز","اختبار فقط","اختبار الربط - لا توجد خدمة","اختبار فقط","غير محدد - اختبار","غير محدد","0 ساعة","0.00","0.00","0.00","0.00"]);
export type MessageKind=keyof typeof templates;
export function isKind(value:unknown):value is MessageKind {return typeof value==="string"&&Object.prototype.hasOwnProperty.call(templates,value);}
export function egyptPhone(value:unknown){
 if(typeof value!=="string"||value.length>40)return null;
 const n=value.trim().replace(/[ +()-]/g,"").replace(/^0020/,"20").replace(/^0(?=1)/,"20");
 return /^201[0125]\d{8}$/.test(n)?n:null;
}
export function cairoMonth(now=new Date()){
 const p=new Intl.DateTimeFormat("en",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit"}).formatToParts(now);
 return p.find(x=>x.type==="year")!.value+"-"+p.find(x=>x.type==="month")!.value;
}
export function canReserve(total:number,cost:number){return Number.isSafeInteger(total)&&total>=0&&Number.isSafeInteger(cost)&&cost>=utilityRateFloor&&total+cost<=monthlyCap;}
export function cleanParam(x:string){return x.replace(/[\r\n\t]+/g," ").replace(/\s+/g," ").trim().slice(0,150);}
export function messageBody(kind:MessageKind,params:readonly string[]){return templates[kind].body.replace(/\{\{(\d+)\}\}/g,(_,n)=>params[Number(n)-1]??"");}
export function dedupeKey(kind:string,id:string,phone:string,params:string[],scope:string){return createHash("sha256").update(JSON.stringify([kind,id,phone,params,scope])).digest("hex");}
export function validSignature(raw:string,signature:string|null,secret:string){
 if(!secret||!signature||!/^sha256=[a-f0-9]{64}$/i.test(signature))return false;
 return timingSafeEqual(createHmac("sha256",secret).update(raw).digest(),Buffer.from(signature.slice(7),"hex"));
}
export function safeEqual(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
export const validPrevious:Record<string,string[]>={sent:["reserved","accepted","unknown"],delivered:["reserved","accepted","unknown","sent","failed"],read:["reserved","accepted","unknown","sent","delivered","failed"],failed:["reserved","accepted","unknown","sent"]};
export const statusLabels:Record<string,string>={reserved:"محجوز للإرسال",accepted:"قبله واتساب",sent:"تم الإرسال",delivered:"تم التسليم",read:"تمت القراءة",failed:"فشل",rejected:"مرفوض",unknown:"نتيجة غير مؤكدة"};

export function confirmationAmounts(price:number,deposit:number,netCents:number){
 const total=Math.round(price*100),required=Math.round(deposit*100);
 if(![total,required,netCents].every(Number.isSafeInteger)||total<0||required<0||netCents<0)throw Error("Invalid confirmation amounts");
 const money=(cents:number)=>(cents/100).toFixed(2);
 return [money(total),money(Math.min(required,total)),money(netCents),money(Math.max(0,total-netCents))];
}
// A confirmation is a once-per-booking event, independent of later changes to the invoice.
export function messageKey(kind:string,id:string,phone:string,params:string[],scope:string){
 if(kind==="production_test")return dedupeKey(kind,"one-time", "", [], "");
 return kind==="booking_confirmed"?dedupeKey(kind,id,"",[],""):dedupeKey(kind,id,phone,params,scope);
}
export function productionTestAllowed(mode:string,recipient:string|null,input:{kind:string;id:string;phone:string;template:string;params:string[];lang:string;scope:string;expectedBody:string;consentSource:string}){
 if(mode!=="production_test")return input.kind!=="production_test";
 return !!recipient&&input.kind==="production_test"&&input.id==="one-time"&&input.phone===recipient&&input.template===templates.booking_confirmed.name&&input.lang==="ar"&&input.scope===""&&input.expectedBody===templates.booking_confirmed.body&&input.consentSource==="test_owner"&&input.params.length===productionTestParams.length&&input.params.every((v,i)=>v===productionTestParams[i]);
}
export function confirmationCanAutoSend(mode:string,enabled:boolean,consent:boolean,newlyConfirmed:boolean){
 return mode==="live"&&enabled&&consent&&newlyConfirmed;
}

// One explicitly re-enabled retry is allowed only after a definite permission rejection
// of the identical probe. The original and retry reservations have separate stable keys.
export function productionPermissionRetryAllowed(mode:string,enabled:boolean,previous:{status:string;errorCode:string|null;recipient:string;templateName:string}|null,phone:string,template:string){
 return mode==="production_test"&&enabled&&previous?.status==="rejected"&&previous.errorCode==="10"&&previous.recipient===phone&&previous.templateName===template&&template===templates.booking_confirmed.name;
}
export function productionPermissionRetryKey(){return dedupeKey("production_test","one-time-permission-retry","",[],"");}
export function safeProviderSubcode(value:unknown){return typeof value==="number"&&Number.isSafeInteger(value)&&value>0&&value<=999999999?String(value):undefined;}

// Status webhooks may include free-text provider details. Retain only validated numeric codes.
export function deliveryErrorCode(errors:unknown):string|undefined{
 if(!Array.isArray(errors))return undefined;
 for(const entry of errors.slice(0,20)){
  if(!entry||typeof entry!=="object"||Array.isArray(entry))continue;
  const code=safeProviderSubcode(entry.code);
  if(!code)continue;
  const subcode=safeProviderSubcode(entry.error_subcode);
  return subcode?code+"/"+subcode:code;
 }
 return undefined;
}

// One owner-reviewed diagnostic after the existing permission retry was accepted
// but definitively failed without a stored delivery error. Never widen destinations.
type ProductionProbeState={status:string;errorCode:string|null;recipient:string;templateName:string;metaId:string|null};
export function productionDiagnosticRetryAllowed(mode:string,enabled:boolean,original:ProductionProbeState|null,retry:ProductionProbeState|null,phone:string,template:string){
 return mode==="production_test"&&enabled&&productionPermissionRetryAllowed(mode,true,original,phone,template)&&original?.metaId===null&&retry?.status==="failed"&&retry.errorCode===null&&retry.recipient===phone&&retry.templateName===template&&typeof retry.metaId==="string"&&/^wamid\.[A-Za-z0-9_+=/-]{1,500}$/.test(retry.metaId);
}
export function productionDiagnosticRetryKey(){return dedupeKey("production_test","one-time-delivery-diagnostic","",[],"");}
