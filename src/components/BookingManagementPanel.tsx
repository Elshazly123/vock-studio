"use client";
import {useEffect,useState,useRef} from "react";
import {getBookingManagement,editBooking,cancelManagedBooking,getCancellationPolicy,saveCancellationPolicy} from "@/lib/admin-actions";
type Details=NonNullable<Awaited<ReturnType<typeof getBookingManagement>>>;
const field="w-full rounded border border-neutral-700 bg-neutral-950 px-3 py-2 text-neutral-100 text-sm";
const events:Record<string,string>={"booking.rescheduled":"تعديل / تأجيل","booking.cancelled":"إلغاء","booking.confirmed":"تأكيد","booking.created_manual":"حجز يدوي","booking.hours_redeemed":"حجز من الرصيد"};
export default function BookingManagementPanel({id,sets,onClose,onSaved}:{id:string;sets:{id:string;name:string;isActive:boolean}[];onClose:()=>void;onSaved:()=>void}){
 const [d,setD]=useState<Details|null>(null),[error,setError]=useState(""),[result,setResult]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const [date,setDate]=useState(""),[start,setStart]=useState(""),[setId,setSetId]=useState(""),[hours,setHours]=useState(1),[reason,setReason]=useState(""),[override,setOverride]=useState(false),[mode,setMode]=useState<"auto"|"restore"|"retain">("auto");
 const lock=useRef(false);
 async function refresh(){
  try{const x=await getBookingManagement(id);if(!x){setError("الحجز غير موجود");return;}setD(x);setDate(x.date);setStart(x.startTime);setSetId(x.setId);setHours(x.tierHours);setReason("");setOverride(false);setMode("auto");}catch{setError("تعذر تحميل الحجز");}finally{setLoading(false);}
 }
 useEffect(()=>{void refresh()},[id]);
 const delta=d?hours-d.tierHours:0;
 async function submit(cancel:boolean){
  if(!d||lock.current||reason.trim().length<2)return;
  if(cancel&&!window.confirm("هل تريد إلغاء الحجز؟ راجع المبالغ المدفوعة وسياسة استرجاع الساعات قبل التأكيد."))return;
  lock.current=true;setBusy(true);setError("");setResult("");
  try{
   if(cancel){const r=await cancelManagedBooking({id,version:d.updatedAt,reason,mode});if("error" in r){setError(r.error??"تعذر الإلغاء");return;}setResult("تم الإلغاء — الساعات المسترجعة: "+r.restoredHours);}
   else{const r=await editBooking({id,version:d.updatedAt,setId,date,startTime:start,hours,reason,override});if("error" in r){setError(r.error??"تعذر التعديل");return;}setResult("تم حفظ التعديل");}
   await refresh();onSaved();
  }catch{setError("تعذر تنفيذ العملية. أعد تحميل الحجز قبل المحاولة.");}finally{lock.current=false;setBusy(false);}
 }
 return <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 p-4" dir="rtl"><section role="dialog" aria-modal="true" aria-label="إدارة الحجز" className="mx-auto my-6 max-w-xl space-y-4 rounded border border-neutral-700 bg-neutral-900 p-5">
 <header className="flex justify-between"><h2 className="text-xl font-black text-neutral-50">إدارة الحجز</h2><button disabled={busy} onClick={onClose} className="btn-secondary">إغلاق</button></header>
 {loading&&<p>جاري التحميل...</p>}{d&&<>
 <p className="text-sm text-neutral-400">الموعد الحالي: {d.date} — {d.startTime} · {d.tierHours} ساعة</p>
 {d.wallet&&<p className="text-orange-300 text-sm">رصيد العميل: {d.wallet.remainingHours} / {d.wallet.totalHours} ساعة</p>}
 {d.status!=="cancelled"&&<>
 <form className="space-y-3" onSubmit={e=>{e.preventDefault();void submit(false)}}>
 <div className="grid gap-3 sm:grid-cols-2"><label>اللوكيشن<select className={field} value={setId} onChange={e=>setSetId(e.target.value)} disabled={busy}>{sets.filter(s=>s.isActive||s.id===d.setId).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>التاريخ<input className={field} type="date" required value={date} onChange={e=>setDate(e.target.value)} disabled={busy}/></label><label>الساعة<input className={field} required type="time" value={start} onChange={e=>setStart(e.target.value)} disabled={busy}/></label><label>المدة بالساعات<input className={field} type="number" min={1} max={12} step={1} required value={hours} onChange={e=>setHours(+e.target.value)} disabled={busy||!d.wallet}/></label></div>
 {d.wallet?<p className="text-sm">الرصيد بعد التعديل: {d.wallet.remainingHours-delta} ساعة {delta>0?"(خصم "+delta+")":delta<0?"(استرجاع "+(-delta)+")":"(بدون خصم إضافي)"}</p>:<p className="text-xs text-neutral-400">تعديل الموعد واللوكيشن يحافظ على المبالغ الأصلية. تعديل المدة النقدية يحتاج تسوية مالية منفصلة.</p>}
 <label className="block">سبب التعديل أو الإلغاء<textarea required minLength={2} maxLength={500} className={field} value={reason} onChange={e=>setReason(e.target.value)} disabled={busy}/></label>
 {d.isOwner&&<label className="flex gap-2 text-sm"><input type="checkbox" checked={override} onChange={e=>setOverride(e.target.checked)} disabled={busy}/> استثناء مهلة التعديل ({d.cutoff} ساعة)</label>}
 <button className="btn-primary w-full" disabled={busy||reason.trim().length<2||!!(d.wallet&&d.wallet.remainingHours-delta<0)}>حفظ التعديل / التأجيل</button></form>
 <div className="border-t border-neutral-700 pt-4 space-y-2"><h3 className="font-semibold">إلغاء الحجز</h3>{d.wallet&&<><p className="text-xs text-neutral-400">السياسة الحالية: استرجاع الساعات عند الإلغاء قبل الموعد بـ {d.cutoff} ساعة على الأقل.</p>{d.isOwner&&<select className={field} value={mode} onChange={e=>setMode(e.target.value as typeof mode)} disabled={busy}><option value="auto">تطبيق السياسة تلقائيًا</option><option value="restore">استثناء: إلغاء مع استرجاع الساعات</option><option value="retain">استثناء: إلغاء بدون استرجاع</option></select>}</>}
 <button className="w-full rounded border border-red-600 py-2 text-red-400" disabled={busy||reason.trim().length<2} onClick={()=>void submit(true)}>إلغاء الحجز</button></div></>}
 <details className="border-t border-neutral-700 pt-3"><summary>سجل العمليات ({d.history.length})</summary>{d.history.map(h=><div className="my-2 rounded border border-neutral-800 p-2 text-xs text-neutral-300" key={h.id}><strong>{events[h.event]??h.event}</strong><p>{new Date(h.createdAt).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</p>{h.details&&<pre className="whitespace-pre-wrap break-all text-neutral-400">{JSON.stringify(h.details,null,2)}</pre>}</div>)}</details></>}
 {error&&<p role="alert" className="text-red-400 text-sm">{error}</p>}{result&&<p role="status" className="text-green-400 text-sm">{result}</p>}</section></div>;
}
export function CancellationPolicyPanel(){
 const [hours,setHours]=useState<number|null>(null),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{getCancellationPolicy().then(setHours).catch(()=>setMessage("تعذر تحميل السياسة"));},[]);
 return <form className="mt-5 space-y-3 rounded border border-neutral-700 p-4" onSubmit={async e=>{e.preventDefault();if(hours===null||busy)return;setBusy(true);try{const r=await saveCancellationPolicy(hours);setMessage(r.error??"تم حفظ السياسة");}catch{setMessage("تعذر الحفظ");}finally{setBusy(false);}}}><h3 className="font-bold">سياسة الإلغاء والتأجيل</h3><label className="block text-sm">أقل مدة قبل الموعد بالساعات لاسترجاع الرصيد والتعديل<input className={field} type="number" required min={0} max={168} step={1} value={hours??""} onChange={e=>setHours(e.target.valueAsNumber)} disabled={busy||hours===null}/></label><p className="text-xs text-neutral-400">صاحب الحساب فقط يمكنه تغيير المهلة أو عمل استثناء. لا يوجد رد نقدي تلقائي.</p><button className="btn-primary" disabled={busy||hours===null||!Number.isInteger(hours)||hours<0||hours>168}>حفظ السياسة</button>{message&&<p role="status" className="text-sm">{message}</p>}</form>;
}
