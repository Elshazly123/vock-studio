import {budgetAllows,controlAllows,defaultWhatsAppControl,jobIsFresh,jobLeaseMs,managerStatusLabels,queueReasonLabels,safeErrorExplanation} from "./whatsapp-manager-policy";
import {cairoMonth,isKind,messageBody,productionTestParams,safeProviderSubcode,statusLabels,templates,type MessageKind,monthlyCap} from "./whatsapp-policy";

export const templateKinds=Object.keys(templates) as MessageKind[];
const sampleParams:Record<MessageKind,readonly string[]>={
 booking_confirmed:productionTestParams,booking_reminder:["عميل تجريبي","2030-01-15","12:00","2"],
 booking_cancelled:["عميل تجريبي","2030-01-15","12:00"],quotation:["عميل تجريبي","DEMO","EXAMPLE-NOT-A-REAL-QUOTE"],
 editing_update:["عميل تجريبي","جارٍ المونتاج","2030-01-15"],wallet_balance:["عميل تجريبي","5","2030-01-15"]
};
export function templatePreviews(){return templateKinds.map(kind=>({kind,name:templates[kind].name,label:templates[kind].label,body:messageBody(kind,sampleParams[kind]),variables:sampleParams[kind].length,automatic:kind==="booking_confirmed",blocked:kind==="quotation"}));}

export const simulationCases=[
 ["ready","حجز مؤكد وموافقة صالحة"],["paused","الإرسال متوقف"],["no_consent","الموافقة غير موجودة أو الرقم تغير"],["optout","العميل أوقف الرسائل"],
 ["duplicate","توجد محاولة سابقة"],["expired","الطلب تجاوز المهلة"],["budget","الميزانية لا تكفي"],["template","القالب غير مطابق"],["unknown","النتيجة السابقة غير مؤكدة"],["not_confirmed","الحجز غير مؤكد"]
] as const;
export function simulateConfirmation(scenario:unknown){
 const key=simulationCases.find(([id])=>id===scenario)?.[0];
 if(!key)return null;
 const at=new Date("2026-12-28T12:00:00Z");
 const control={...defaultWhatsAppControl,paused:key==="paused",automatic:true};
 const checks=[
  {label:"بوابة التشغيل",pass:controlAllows(control,true,false)},
  {label:"حجز مؤكد",pass:key!=="not_confirmed"},
  {label:"موافقة مرتبطة بالرقم",pass:key!=="no_consent"},
  {label:"العميل لم يوقف الرسائل",pass:key!=="optout"},
  {label:"الطلب داخل المهلة",pass:jobIsFresh(key==="expired"?new Date(at.getTime()-86400000):at,at)},
  {label:"لا توجد محاولة سابقة أو غير مؤكدة",pass:key!=="duplicate"&&key!=="unknown"},
  {label:"القالب معتمد ومطابق (افتراضيًا)",pass:key!=="template"},
  {label:"داخل السقف التقديري",pass:budgetAllows(key==="budget"?monthlyCap:0,4000,monthlyCap)}
 ];
 return {key,checks,eligible:checks.every(x=>x.pass),body:messageBody("booking_confirmed",productionTestParams),actualCostMicros:0,providerRequests:0,ledgerWrites:0};
}
export type TemplateHealthState="ready"|"missing"|"unapproved"|"mismatch"|"unavailable";
export type TemplateHealth={kind:MessageKind;state:TemplateHealthState;code?:string};
type ProviderTemplate={name?:unknown;status?:unknown;category?:unknown;language?:unknown;components?:unknown};
export function classifyTemplate(kind:MessageKind,data:unknown):TemplateHealthState{
 if(!data||typeof data!=="object"||!("data" in data)||!Array.isArray(data.data))return "unavailable";
 const matches=(data.data as ProviderTemplate[]).filter(t=>t&&t.name===templates[kind].name&&t.language==="ar");
 if(!matches.length)return "missing";
 if(!matches.some(t=>t.status==="APPROVED"))return "unapproved";
 return matches.some(t=>t.status==="APPROVED"&&t.category==="UTILITY"&&Array.isArray(t.components)&&t.components.length===1&&t.components[0]?.type==="BODY"&&t.components[0]?.text===templates[kind].body)?"ready":"mismatch";
}
// Read only: fixed Meta host, GET only, no recipients, strict credential validation, no raw response leaves the server.
export async function checkTemplateHealth(config:{version:string;wabaId:string;accessToken:string},fetcher:typeof fetch=fetch):Promise<TemplateHealth[]>{
 if(!/^v\d{2}\.0$/.test(config.version)||!/^\d+$/.test(config.wabaId)||config.accessToken.length<=20)return templateKinds.map(kind=>({kind,state:"unavailable"}));
 return Promise.all(templateKinds.map(async(kind):Promise<TemplateHealth>=>{
  try{
   const url=new URL("https://graph.facebook.com/"+config.version+"/"+config.wabaId+"/message_templates");
   url.search=new URLSearchParams({name:templates[kind].name,fields:"name,status,category,language,components",limit:"100"}).toString();
   const res=await fetcher(url,{method:"GET",headers:{Authorization:"Bearer "+config.accessToken},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
   const data:unknown=await res.json().catch(()=>null);
   if(!res.ok){
    const error=data&&typeof data==="object"&&"error" in data?data.error:null;
    const code=error&&typeof error==="object"&&"code" in error?safeProviderSubcode(error.code):undefined;
    return {kind,state:"unavailable",code:code??String(res.status)};
   }
   return {kind,state:classifyTemplate(kind,data)};
  }catch{return {kind,state:"unavailable"};}
 }));
}
export function reconcileExpiredJob(job:{state:string;createdAt:Date;updatedAt:Date},ledgerStatus:string|null,now=new Date()){
 const elapsed=now.getTime()-job.updatedAt.getTime();
 if(job.state!=="processing"||!Number.isFinite(elapsed)||elapsed<jobLeaseMs)return null;
 if(ledgerStatus!==null)return ["accepted","sent","delivered","read"].includes(ledgerStatus)?{state:"submitted",reason:null}:{state:"review",reason:"review"};
 if(!jobIsFresh(job.createdAt,now))return {state:"skipped",reason:"expired"};
 return {state:"review",reason:"lease"};
}
export function reportMonth(input:unknown,now=new Date()){
 const current=cairoMonth(now);
 return typeof input==="string"&&/^20\d{2}-(?:0[1-9]|1[0-2])$/.test(input)&&input<=current?input:current;
}
export function ledgerFilters(input:{status?:unknown;kind?:unknown;month?:unknown;booking?:unknown;last4?:unknown},now=new Date()){
 return {month:reportMonth(input.month,now),status:typeof input.status==="string"&&Object.hasOwn(statusLabels,input.status)?input.status:undefined,kind:isKind(input.kind)||input.kind==="test"||input.kind==="production_test"?input.kind:undefined,booking:typeof input.booking==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(input.booking)?input.booking:undefined,last4:typeof input.last4==="string"&&/^\d{4}$/.test(input.last4)?input.last4:undefined};
}
export const bookingMessageKinds=["booking_confirmed","booking_reminder","booking_cancelled","editing_update"];
export function bookingTimeline(job:{state:string;reason:string|null;createdAt:Date;updatedAt:Date}|null,rows:readonly {id:string;kind:string;status:string;errorCode:string|null;createdAt:Date;updatedAt:Date}[]){
 const events:{id:string;at:string;label:string;detail:string}[]=[];
 const safeStatus=(status:string)=>Object.hasOwn(statusLabels,status)?statusLabels[status]:"حالة تحتاج مراجعة";
 if(job){
  events.push({id:"queue-created",at:job.createdAt.toISOString(),label:"إنشاء طلب التأكيد",detail:"تم تسجيل الطلب في الطابور"});
  events.push({id:"queue-updated",at:job.updatedAt.toISOString(),label:"آخر حالة للطابور",detail:(Object.hasOwn(managerStatusLabels,job.state)?managerStatusLabels[job.state]:"تحتاج مراجعة")+(job.reason&&Object.hasOwn(queueReasonLabels,job.reason)?" — "+queueReasonLabels[job.reason]:"")});
 }
 for(const row of rows){
  if(!bookingMessageKinds.includes(row.kind)||!isKind(row.kind))continue;
  events.push({id:row.id+"-created",at:row.createdAt.toISOString(),label:templates[row.kind].label,detail:"تم تسجيل محاولة الإرسال"});
  events.push({id:row.id+"-updated",at:row.updatedAt.toISOString(),label:"آخر حالة للمحاولة",detail:safeStatus(row.status)+(["failed","rejected"].includes(row.status)?" — "+safeErrorExplanation(row.errorCode):"")});
 }
 return events.sort((a,b)=>b.at.localeCompare(a.at));
}
export function costCsv(month:string,rows:readonly {kind:string;status:string;count:number;micros:number}[]){
 // Only known, constant labels and non-negative numeric values; no customer or formula-capable text.
 const lines=["month,kind,status,attempts,estimated_usd"];
 if(!/^20\d{2}-(?:0[1-9]|1[0-2])$/.test(month))return lines[0]+"\r\n";
 for(const r of rows){
  if(!isKind(r.kind)&&!["test","production_test"].includes(r.kind)||!Object.hasOwn(statusLabels,r.status)||!Number.isSafeInteger(r.count)||r.count<0||!Number.isSafeInteger(r.micros)||r.micros<0)continue;
  lines.push([month,r.kind,r.status,r.count,(r.micros/1e6).toFixed(6)].join(","));
 }
 return lines.join("\r\n")+"\r\n";
}
