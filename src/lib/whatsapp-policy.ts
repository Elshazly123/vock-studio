import {createHash,createHmac,timingSafeEqual} from "node:crypto";

export const monthlyCap=2_000_000;
export const utilityRateFloor=3600;
export const templates={
 booking_confirmed:{name:"vock_booking_confirmed_ar",label:"تأكيد الحجز",body:"أهلاً {{1}}، تم تأكيد حجزك في VOCK Studio يوم {{2}} الساعة {{3}} لمدة {{4}} ساعة. شكراً لك."},
 booking_reminder:{name:"vock_booking_reminder_ar",label:"تذكير بالحجز",body:"أهلاً {{1}}، تذكير بحجزك في VOCK Studio يوم {{2}} الساعة {{3}} لمدة {{4}} ساعة. في انتظارك."},
 booking_cancelled:{name:"vock_booking_cancelled_ar",label:"إلغاء الحجز",body:"أهلاً {{1}}، تم إلغاء حجزك في VOCK Studio يوم {{2}} الساعة {{3}}. شكراً لك."},
 quotation:{name:"vock_requested_quote_ar",label:"عرض السعر المطلوب",body:"أهلاً {{1}}، عرض السعر رقم {{2}} الذي طلبته من VOCK Studio متاح على https://vockstudio.com/quote/{{3}}."},
 editing_update:{name:"vock_editing_update_ar",label:"متابعة المونتاج",body:"أهلاً {{1}}، تحديث بخصوص طلب المونتاج الخاص بك في VOCK Studio: {{2}}. الموعد المحدد: {{3}}."},
 wallet_balance:{name:"vock_wallet_balance_ar",label:"رصيد الساعات",body:"أهلاً {{1}}، رصيد ساعاتك المتبقي لدى VOCK Studio هو {{2}} ساعة، صالح حتى {{3}}. شكراً لك."},
} as const;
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
export function messageBody(kind:MessageKind,params:string[]){return templates[kind].body.replace(/\{\{(\d+)\}\}/g,(_,n)=>params[Number(n)-1]??"");}
export function dedupeKey(kind:string,id:string,phone:string,params:string[],scope:string){return createHash("sha256").update(JSON.stringify([kind,id,phone,params,scope])).digest("hex");}
export function validSignature(raw:string,signature:string|null,secret:string){
 if(!secret||!signature||!/^sha256=[a-f0-9]{64}$/i.test(signature))return false;
 return timingSafeEqual(createHmac("sha256",secret).update(raw).digest(),Buffer.from(signature.slice(7),"hex"));
}
export function safeEqual(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
export const validPrevious:Record<string,string[]>={sent:["reserved","accepted","unknown"],delivered:["reserved","accepted","unknown","sent","failed"],read:["reserved","accepted","unknown","sent","delivered","failed"],failed:["reserved","accepted","unknown","sent"]};
export const statusLabels:Record<string,string>={reserved:"محجوز للإرسال",accepted:"قبله واتساب",sent:"تم الإرسال",delivered:"تم التسليم",read:"تمت القراءة",failed:"فشل",rejected:"مرفوض",unknown:"نتيجة غير مؤكدة"};
