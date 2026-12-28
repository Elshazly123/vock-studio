"use client";
import BookingSlotPreview from "./BookingSlotPreview";
import {useEffect,useState,useRef} from "react";
import {formatEGP} from "@/lib/types";
import {getBookingManagement,editBooking,cancelManagedBooking,getCancellationPolicy,saveCancellationPolicy,recordBookingPayment} from "@/lib/admin-actions";
type Details=NonNullable<Awaited<ReturnType<typeof getBookingManagement>>>;
const field="w-full rounded border border-neutral-700 bg-neutral-950 px-3 py-2 text-neutral-100 text-sm";
const events:Record<string,string>={"booking.rescheduled":"تعديل / تأجيل","booking.cancelled":"إلغاء","booking.archived":"نقل للأرشيف","booking.unarchived":"استعادة للقائمة","booking.confirmed":"تأكيد","booking.created_manual":"حجز يدوي","booking.hours_redeemed":"حجز من الرصيد"};
export default function BookingManagementPanel({id,sets,onClose,onSaved}:{id:string;sets:{id:string;name:string;isActive:boolean}[];onClose:()=>void;onSaved:()=>void}){
 const [d,setD]=useState<Details|null>(null),[error,setError]=useState(""),[result,setResult]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const [date,setDate]=useState(""),[start,setStart]=useState(""),[setId,setSetId]=useState(""),[hours,setHours]=useState(1),[reason,setReason]=useState(""),[override,setOverride]=useState(false),[mode,setMode]=useState<"auto"|"restore"|"retain">("auto");
 const lock=useRef(false);
 const [kind,setKind]=useState<"payment"|"refund">("payment"),[amount,setAmount]=useState(""),[method,setMethod]=useState<"cash"|"transfer"|"other">("transfer"),[financialReason,setFinancialReason]=useState(""),[verified,setVerified]=useState(false);
 const paymentKey=useRef<{signature:string;key:string}|null>(null);
 async function refresh(){
  try{const x=await getBookingManagement(id);if(!x){setError("الحجز غير موجود");return;}setD(x);setDate(x.date);setStart(x.startTime);setSetId(x.setId);setHours(x.tierHours);setReason("");setOverride(false);setMode("auto");}catch{setError("تعذر تحميل الحجز");}finally{setLoading(false);}
 }
 useEffect(()=>{void refresh()},[id]);
 const delta=d?hours-d.tierHours:0;
 const tier=d?.tiers.find(t=>t.hours===hours);
 const quote=d&&!d.wallet&&!d.reelCount&&delta!==0&&tier?Math.max(0,Math.round(tier.price*100)-Math.max(0,Math.round(d.discountAmount*100))):undefined;
 async function savePayment(){
  if(!d||lock.current||!verified||!Number.isFinite(Number(amount))||Number(amount)<=0)return;
  const data={id,version:d.updatedAt,kind,amountCents:Math.round(Number(amount)*100),method,reason:financialReason,verified:true};
  const signature=JSON.stringify(data);if(paymentKey.current?.signature!==signature)paymentKey.current={signature,key:crypto.randomUUID()};
  lock.current=true;setBusy(true);setError("");setResult("");
  try{const r=await recordBookingPayment({...data,key:paymentKey.current.key});if("error" in r){setError(r.error??"تعذر التسجيل");return;}setResult("تم تسجيل الحركة المالية");setAmount("");setFinancialReason("");setVerified(false);paymentKey.current=null;await refresh();onSaved();}catch{setError("راجع سجل المدفوعات قبل إعادة المحاولة");}finally{lock.current=false;setBusy(false);}
 }
 async function submit(cancel:boolean){
  if(!d||lock.current||reason.trim().length<2)return;
  if(cancel&&!window.confirm("هل تريد إلغاء الحجز؟ راجع المبالغ المدفوعة وسياسة استرجاع الساعات قبل التأكيد."))return;
  lock.current=true;setBusy(true);setError("");setResult("");
  try{
   if(cancel){const r=await cancelManagedBooking({id,version:d.updatedAt,reason,mode});if("error" in r){setError(r.error??"تعذر الإلغاء");return;}setResult("تم الإلغاء — الساعات المسترجعة: "+r.restoredHours);}
   else{const r=await editBooking({id,version:d.updatedAt,setId,date,startTime:start,hours,reason,override,expectedPriceCents:quote});if("error" in r){setError(r.error??"تعذر التعديل");return;}setResult("تم حفظ التعديل");}
   await refresh();onSaved();
  }catch{setError("تعذر تنفيذ العملية. أعد تحميل الحجز قبل المحاولة.");}finally{lock.current=false;setBusy(false);}
 }
 return <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 p-4" dir="rtl"><section role="dialog" aria-modal="true" aria-label="إدارة الحجز" className="mx-auto my-6 max-w-xl space-y-4 rounded border border-neutral-700 bg-neutral-900 p-5">
 <header className="flex justify-between"><h2 className="text-xl font-black text-neutral-50">إدارة الحجز</h2><button disabled={busy} onClick={onClose} className="btn-secondary">إغلاق</button></header>
 {loading&&<p>جاري التحميل...</p>}{d&&<>
 <p className="text-sm text-neutral-400">الموعد الحالي: {d.date} — {d.startTime} · {d.tierHours} ساعة</p>
 {d.reelCount&&<p className="text-orange-300 text-sm">{d.reelPackageName} · {d.reelCount} ريلز في جلسة واحدة — السعر المتفق عليه محفوظ.</p>}
 {d.wallet&&<p className="text-orange-300 text-sm">رصيد العميل: {d.wallet.remainingHours} / {d.wallet.totalHours} ساعة</p>}
 {d.status!=="cancelled"&&<>
 <form className="space-y-3" onSubmit={e=>{e.preventDefault();void submit(false)}}>
 <div className="grid gap-3 sm:grid-cols-2"><label>اللوكيشن<select className={field} value={setId} onChange={e=>setSetId(e.target.value)} disabled={busy}>{sets.filter(s=>s.isActive||s.id===d.setId).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>التاريخ<input className={field} type="date" required value={date} onChange={e=>setDate(e.target.value)} disabled={busy}/></label><label>الساعة<input className={field} required type="time" value={start} onChange={e=>setStart(e.target.value)} disabled={busy}/></label><label>المدة بالساعات{(d.wallet||d.reelCount)?<input className={field} type="number" min={1} max={d.wallet?12:24} step={1} required value={hours} onChange={e=>setHours(+e.target.value)} disabled={busy||(!d.wallet&&(!d.isOwner||d.status!=="confirmed"))}/>:<select className={field} value={hours} onChange={e=>setHours(+e.target.value)} disabled={busy||!d.isOwner||d.status!=="confirmed"}>{[...new Set([d.tierHours,...d.tiers.map(t=>t.hours)])].sort((a,b)=>a-b).map(h=><option key={h} value={h}>{h} ساعة</option>)}</select>}</label></div>
 {d.wallet?<p className="text-sm">الرصيد بعد التعديل: {d.wallet.remainingHours-delta} ساعة {delta>0?"(خصم "+delta+")":delta<0?"(استرجاع "+(-delta)+")":"(بدون خصم إضافي)"}</p>:<p className="text-xs text-neutral-400">{d.reelCount?"باقة عدد الريلز: تغيير الموعد أو مدة التصوير يحافظ على سعر الباقة وعدد الريلز.":delta===0?"تعديل الموعد واللوكيشن يحافظ على السعر الأصلي.":quote===undefined?"لا توجد تسعيرة لهذه المدة.":"السعر الجديد: "+formatEGP(quote/100)+" — فرق السعر: "+formatEGP(quote/100-d.price)+" (الخصم الأصلي كمبلغ ثابت؛ العربون الأصلي محفوظ للتاريخ)"}</p>}
 {quote!==undefined&&d.totals.net>quote&&<p role="status" className="rounded border border-amber-600/60 p-2 text-sm text-amber-300">بعد تعديل المدة سيصبح هناك مبلغ زائد قدره {formatEGP((d.totals.net-quote)/100)}. لا يتم رد المبلغ تلقائيًا؛ سجّل التسوية الفعلية في قسم المدفوعات.</p>}
 <BookingSlotPreview setId={setId} date={date} startTime={start} hours={hours} excludeBookingId={id} disabled={busy}/>
 <label className="block">سبب التعديل أو الإلغاء<textarea required minLength={2} maxLength={500} className={field} value={reason} onChange={e=>setReason(e.target.value)} disabled={busy}/></label>
 {d.isOwner&&<label className="flex gap-2 text-sm"><input type="checkbox" checked={override} onChange={e=>setOverride(e.target.checked)} disabled={busy}/> استثناء مهلة التعديل ({d.cutoff} ساعة)</label>}
 <button className="btn-primary w-full" disabled={busy||reason.trim().length<2||!!(d.wallet&&d.wallet.remainingHours-delta<0)}>حفظ التعديل / التأجيل</button></form>
 <div className="border-t border-neutral-700 pt-4 space-y-2"><h3 className="font-semibold">إلغاء الحجز</h3>{d.wallet&&<><p className="text-xs text-neutral-400">السياسة الحالية: استرجاع الساعات عند الإلغاء قبل الموعد بـ {d.cutoff} ساعة على الأقل.</p>{d.isOwner&&<select className={field} value={mode} onChange={e=>setMode(e.target.value as typeof mode)} disabled={busy}><option value="auto">تطبيق السياسة تلقائيًا</option><option value="restore">استثناء: إلغاء مع استرجاع الساعات</option><option value="retain">استثناء: إلغاء بدون استرجاع</option></select>}</>}
 <button className="w-full rounded border border-red-600 py-2 text-red-400" disabled={busy||reason.trim().length<2} onClick={()=>void submit(true)}>إلغاء الحجز</button></div></>}
 {!d.wallet&&<section className="space-y-2 border-t border-neutral-700 pt-3"><h3 className="font-bold">التسوية المالية</h3><div className="grid grid-cols-2 gap-2 text-sm"><span>{d.status==="cancelled"?"قيمة الحجز سابقًا (للسجل)":"قيمة الحجز"}: {formatEGP(d.price)}</span><span>{d.status==="cancelled"?"العربون المطلوب سابقًا":"العربون المطلوب أصلاً"}: {formatEGP(d.depositAmount)}</span><span>تحصيل مسجل: {formatEGP(d.totals.received/100)}</span><span>رد مسجل: {formatEGP(d.totals.refunded/100)}</span><span>صافي التحصيل: {formatEGP(d.totals.net/100)}</span>{d.status==="cancelled"?<span>المستحق عن الجلسة الملغية: {formatEGP(0)}</span>:<span>{d.totals.net>d.price*100?"رصيد زائد":"متبقي وفق السجل"}: {formatEGP(Math.abs(Math.round(d.price*100)-d.totals.net)/100)}</span>}</div><p className="text-xs text-neutral-400">المبالغ القديمة لا تعتبر تحصيلاً تلقائياً. سجّل المقبوض الفعلي بعد مراجعته. لا يتم تحويل أو رد أموال من الموقع. {d.status==="cancelled"?"الحجز الملغي لا يُحتسب ضمن الحجوزات المؤكدة؛ سجّل فقط أي رد نقدي تم بالفعل.":""}</p>
 {d.isOwner&&d.status!=="cancelled"&&d.totals.net>Math.round(d.price*100)&&<p role="status" className="text-sm text-amber-300">يوجد رصيد زائد يحتاج مراجعة وتسوية مالية يدوية.</p>}
 {d.isOwner&&<form className="space-y-2" onSubmit={e=>{e.preventDefault();void savePayment()}}><select className={field} value={kind} onChange={e=>setKind(e.target.value as typeof kind)} disabled={busy}><option value="payment">تسجيل مبلغ مستلم</option><option value="refund">تسجيل رد مبلغ فعلي</option></select><input className={field} type="number" min="0.01" max="1000000" step="0.01" required placeholder="المبلغ بالجنيه" value={amount} onChange={e=>setAmount(e.target.value)} disabled={busy}/><select className={field} value={method} onChange={e=>setMethod(e.target.value as typeof method)} disabled={busy}><option value="transfer">تحويل</option><option value="cash">نقدي</option><option value="other">أخرى</option></select><input className={field} value={financialReason} onChange={e=>setFinancialReason(e.target.value)} placeholder="السبب / مرجع العملية" required minLength={2} maxLength={500} disabled={busy}/><label className="flex gap-2 text-sm"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)} disabled={busy}/> تم التحقق من تنفيذ الحركة المالية فعليًا</label><button className="btn-primary" disabled={busy||!verified}>تسجيل الحركة</button></form>}
 {d.payments.map(p=><p key={p.id} className="text-xs text-neutral-400">{p.kind==="payment"?"تحصيل":"رد"} · {formatEGP(p.amountCents/100)} · {p.reason} · {p.createdAt.slice(0,10)}</p>)}</section>}
 <details className="border-t border-neutral-700 pt-3"><summary>سجل واتساب {d.isOwner?"للحجز":"لمحاولاتك"} ({d.whatsappTimeline.length})</summary>
 <p className="text-xs text-neutral-400 mt-2">وقت تسجيل كل محاولة وآخر حالة محفوظة؛ الحالات الوسيطة غير المسجلة لا تظهر.</p>
 {!d.whatsappTimeline.length&&<p className="text-sm text-neutral-400 my-2">لا توجد محاولات مسجلة.</p>}
 {d.whatsappTimeline.map(e=><div key={e.id} className="my-2 rounded border border-neutral-800 p-2 text-xs"><strong>{e.label}</strong><p>{e.detail}</p><time className="text-neutral-400">{new Date(e.at).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</time></div>)}
 <a href={"/admin/whatsapp?booking="+encodeURIComponent(id)} className="text-amber-300 text-xs block mt-2">فتح سجل الرسائل الكامل</a></details>
 <details className="border-t border-neutral-700 pt-3"><summary>سجل العمليات ({d.history.length})</summary>{d.history.map(h=><div className="my-2 rounded border border-neutral-800 p-2 text-xs text-neutral-300" key={h.id}><strong>{events[h.event]??h.event}</strong><p>{new Date(h.createdAt).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</p>{h.details&&<pre className="whitespace-pre-wrap break-all text-neutral-400">{JSON.stringify(h.details,null,2)}</pre>}</div>)}</details></>}
 {error&&<p role="alert" className="text-red-400 text-sm">{error}</p>}{result&&<p role="status" className="text-green-400 text-sm">{result}</p>}</section></div>;
}
export function CancellationPolicyPanel(){
 const [hours,setHours]=useState<number|null>(null),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{getCancellationPolicy().then(setHours).catch(()=>setMessage("تعذر تحميل السياسة"));},[]);
 return <form className="mt-5 space-y-3 rounded border border-neutral-700 p-4" onSubmit={async e=>{e.preventDefault();if(hours===null||busy)return;setBusy(true);try{const r=await saveCancellationPolicy(hours);setMessage(r.error??"تم حفظ السياسة");}catch{setMessage("تعذر الحفظ");}finally{setBusy(false);}}}><h3 className="font-bold">سياسة الإلغاء والتأجيل</h3><label className="block text-sm">أقل مدة قبل الموعد بالساعات لاسترجاع الرصيد والتعديل<input className={field} type="number" required min={0} max={168} step={1} value={hours??""} onChange={e=>setHours(e.target.valueAsNumber)} disabled={busy||hours===null}/></label><p className="text-xs text-neutral-400">تطبق المهلة الجديدة على الحجوزات الجديدة فقط. الحجوزات السابقة تحتفظ بشروطها. صاحب الحساب فقط يمكنه تغيير المهلة أو عمل استثناء. لا يوجد رد نقدي تلقائي.</p><button className="btn-primary" disabled={busy||hours===null||!Number.isInteger(hours)||hours<0||hours>168}>حفظ السياسة</button>{message&&<p role="status" className="text-sm">{message}</p>}</form>;
}


