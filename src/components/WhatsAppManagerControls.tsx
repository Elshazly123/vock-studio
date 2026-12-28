"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {saveWhatsAppControl,drainWhatsAppQueue,recoverUnreservedConfirmation,retryWhatsAppConfirmation} from "@/lib/whatsapp-actions";
type Control={paused:boolean;automatic:boolean;manual:boolean;staffManual:boolean;monthlyLimitMicros:number};
export function WhatsAppManagerControls({control,live,autoAvailable,pending}:{control:Control;live:boolean;autoAvailable:boolean;pending:number}){
 const router=useRouter(),[draft,setDraft]=useState(control),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const save=async(value:Control)=>{setBusy(true);setMessage("");try{const r=await saveWhatsAppControl(value);setMessage(r.message);if(r.ok){setDraft(value);router.refresh();}}catch{setMessage("تعذر الحفظ.");}finally{setBusy(false);}};
 return <section className="va-panel mb-5">
  <div className="va-section-head"><h2>التحكم في الإرسال</h2><span className="va-status" data-status={!live||control.paused?"pending":"confirmed"}>{!live?"مقفول قبل التفعيل":control.paused?"متوقف":"متاح"}</span></div>
  <p className="va-muted mb-3">إيقاف الإرسال يمنع حجز محاولات جديدة فورًا؛ الطلب الذي بدأ بالفعل قد يكمل مع Meta. لا يعطل استقبال تحديثات التسليم.</p>
  <div className="grid gap-3 sm:grid-cols-2">
   <label className="flex gap-2 items-center"><input type="checkbox" disabled={busy||!live} checked={!draft.paused} onChange={e=>setDraft(v=>({...v,paused:!e.target.checked}))}/> السماح بالإرسال</label>
   <label className="flex gap-2 items-center"><input type="checkbox" disabled={busy||!autoAvailable} checked={draft.automatic} onChange={e=>setDraft(v=>({...v,automatic:e.target.checked}))}/> تأكيد الحجز تلقائيًا فقط</label>
   <label className="flex gap-2 items-center"><input type="checkbox" disabled={busy||!live} checked={draft.manual} onChange={e=>setDraft(v=>({...v,manual:e.target.checked,staffManual:e.target.checked&&v.staffManual}))}/> الإرسال اليدوي من الموقع</label>
   <label className="flex gap-2 items-center"><input type="checkbox" disabled={busy||!live||!draft.manual} checked={draft.staffManual} onChange={e=>setDraft(v=>({...v,staffManual:e.target.checked}))}/> السماح للموظفين المخولين بالإرسال اليدوي</label>
   <label className="block">السقف التقديري الشهري بالدولار<input className="mt-1 w-full rounded border border-neutral-700 bg-neutral-900 p-2" dir="ltr" type="number" min={0} max={2} step={0.01} value={draft.monthlyLimitMicros/1e6} onChange={e=>setDraft(v=>({...v,monthlyLimitMicros:Math.round(Number(e.target.value)*1e6)}))}/></label>
  </div>
  <div className="va-action-row mt-4">
   <button className="va-primary" disabled={busy} onClick={()=>void save(draft)}>حفظ الإعدادات</button>
   <button className="va-link-button" disabled={busy||control.paused} onClick={()=>void save({...control,paused:true,automatic:false,manual:false,staffManual:false})}>إيقاف فوري</button>
   <button className="va-link-button" disabled={busy||!autoAvailable||control.paused||!control.automatic||pending===0} onClick={async()=>{if(!window.confirm("مراجعة حتى 3 طلبات تأكيد متاحة؟ قد يتم إرسال رسائل مدفوعة للعملاء الموافقين فقط."))return;setBusy(true);try{setMessage((await drainWhatsAppQueue(true)).message);router.refresh();}catch{setMessage("تعذر معالجة الطلبات.");}finally{setBusy(false);}}}>معالجة الطلبات المعلقة</button>
  </div>
  {message&&<p className="mt-2" role="status">{message}</p>}
 </section>;
}
export function WhatsAppReviewButton({id,kind}:{id:string;kind:"retry"|"recover"}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),router=useRouter();
 return <div>
  <button type="button" className="va-link-button text-xs" disabled={busy} onClick={async()=>{
   if(!window.confirm(kind==="retry"?"إعادة إرسال مدفوعة واحدة بعد مراجعة سبب الفشل؟ تأكد من موافقة العميل وعدم وصول الرسالة السابقة.":"إعادة معالجة طلب لم تُسجّل له محاولة إرسال؟ تأكد من موافقة العميل."))return;
   setBusy(true);try{const r=kind==="retry"?await retryWhatsAppConfirmation(id,true):await recoverUnreservedConfirmation(id,true);setMessage(r.message);router.refresh();}catch{setMessage("تعذر إكمال الطلب. راجع السجل.");}finally{setBusy(false);}
  }}>{busy?"جارٍ المراجعة…":kind==="retry"?"إعادة محاولة واحدة":"إعادة المعالجة"}</button>
  {message&&<p role="status" className="mt-1 text-xs">{message}</p>}
 </div>;
}
