"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import type {TemplateHealth,simulateConfirmation,templatePreviews} from "@/lib/whatsapp-operations";
import {reviewMetaHealth,reconcileWhatsAppJob} from "@/lib/whatsapp-operations-actions";
type Sim=NonNullable<ReturnType<typeof simulateConfirmation>>;
export function WhatsAppOperations({previews,simulations}:{previews:ReturnType<typeof templatePreviews>;simulations:{label:string;result:Sim}[]}){
 const [chosen,setChosen]=useState("ready"),[template,setTemplate]=useState("booking_confirmed"),[health,setHealth]=useState<{rows:TemplateHealth[];checkedAt:string}|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const sim=simulations.find(x=>x.result.key===chosen)?.result??simulations[0].result;
 const preview=previews.find(p=>p.kind===template)??previews[0];
 const labels={ready:"معتمد ومطابق",missing:"غير موجود بالعربية",unapproved:"غير معتمد",mismatch:"غير مطابق للنص أو النوع",unavailable:"تعذر التحقق"};
 return <div className="grid gap-4 xl:grid-cols-2 mb-5">
 <section className="va-panel"><div className="va-section-head"><h2>محاكاة تأكيد الحجز</h2><span className="text-green-300 text-xs">بدون إرسال أو تكلفة</span></div>
 <label className="block text-sm">اختار سيناريو<select className="mt-1 w-full rounded border border-neutral-700 bg-neutral-900 p-2" value={chosen} onChange={e=>setChosen(e.target.value)}>{simulations.map(x=><option key={x.result.key} value={x.result.key}>{x.label}</option>)}</select></label>
 <p role="status" className={"my-3 font-semibold "+(sim.eligible?"text-green-300":"text-amber-300")}>{sim.eligible?"يجتاز الشروط الافتراضية — لا يتم الإرسال فعليًا":"تم منع الإرسال في المحاكاة"}</p>
 <ul className="space-y-1 text-sm">{sim.checks.map(x=><li key={x.label} className={x.pass?"text-neutral-300":"text-amber-300"}>{x.pass?"✓":"×"} {x.label}</li>)}</ul>
 <p className="va-muted mt-3">بيانات وهمية بالكامل · 0 طلبات Meta · 0 تكلفة · 0 تغييرات في السجل</p></section>
 <section className="va-panel"><div className="va-section-head"><h2>القوالب وصحة الربط</h2><button className="va-link-button" disabled={busy} onClick={async()=>{setBusy(true);setNotice("");setHealth(null);try{const r=await reviewMetaHealth();if(r.ok)setHealth(r);else setNotice(r.message);}catch{setNotice("تعذر الفحص. لم تُرسل أي رسالة.");}finally{setBusy(false);}}}>{busy?"جارٍ التحقق…":"فحص اعتماد Meta"}</button></div>
 <p className="va-muted mb-3">فحص قراءة فقط. المعاينة بأسماء وقيم وهمية؛ تعديل القوالب واعتمادها يتم من Meta.</p>
 {health&&<div role="status" className="mb-3 text-sm"><p className="va-muted">آخر فحص في هذه الصفحة: {new Date(health.checkedAt).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</p><ul className="space-y-1 mt-2">{health.rows.map(r=><li key={r.kind} className={r.state==="ready"?"text-green-300":"text-amber-300"}>{previews.find(p=>p.kind===r.kind)?.label}: {labels[r.state]}{r.code?" ("+r.code+")":""}</li>)}</ul></div>}
 {notice&&<p role="status" className="text-amber-300 mb-2">{notice}</p>}
 <label className="block text-sm">معاينة القالب<select value={template} onChange={e=>setTemplate(e.target.value)} className="mt-1 w-full rounded border border-neutral-700 bg-neutral-900 p-2">{previews.map(p=><option value={p.kind} key={p.kind}>{p.label}</option>)}</select></label>
 <p className="va-muted mt-2 break-all" dir="ltr">{preview.name} · {preview.variables} variables</p>
 <p className="text-xs text-amber-300 mt-1">{preview.blocked?"الإرسال المباشر محظور حتى توثيق رقم المستلم":preview.automatic?"التلقائي فقط بعد التفعيل وموافقة العميل":"إرسال يدوي فقط"}</p>
 <pre dir="rtl" className="mt-3 whitespace-pre-wrap break-words text-sm rounded-lg border border-neutral-800 bg-neutral-950 p-3 font-sans">{preview.body}</pre>
 </section></div>;
}
export function WhatsAppReconcileButton({id}:{id:string}){
 const router=useRouter(),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 return <div><button disabled={busy} className="va-link-button text-xs" onClick={async()=>{if(!window.confirm("تسوية حالة الطلب المعلق بدون إرسال أو تكلفة؟"))return;setBusy(true);try{const r=await reconcileWhatsAppJob(id,true);setMessage(r.message);if(r.ok)router.refresh();}catch{setMessage("تعذر تسوية الحالة.");}finally{setBusy(false);}}}>{busy?"جارٍ التسوية…":"تسوية آمنة بدون إرسال"}</button>{message&&<p role="status" className="text-xs mt-1">{message}</p>}</div>;
}
