"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {listReelCountOffers,saveReelCountOffer,setReelCountOfferActive,deleteReelCountOffer} from "@/lib/reel-count-admin";
import {formatEGP} from "@/lib/types";

type Offer=Awaited<ReturnType<typeof listReelCountOffers>>[number];
const field="w-full rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100";
const blank={id:"",name:"",count:"",hours:"",price:"",active:true};
export default function ReelCountPackages({canManage,canQuotes}:{canManage:boolean;canQuotes:boolean}){
 const [rows,setRows]=useState<Offer[]>([]),[form,setForm]=useState(blank),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[failed,setFailed]=useState(false),[loaded,setLoaded]=useState(false);
 async function refresh(){setRows(await listReelCountOffers());setLoaded(true);}
 useEffect(()=>{void refresh().catch(()=>{setFailed(true);setNotice("تعذر تحميل باقات عدد الريلز")})},[]);
 async function act(fn:()=>Promise<{ok?:boolean}>,reset=false){
  if(busy)return;setBusy(true);setNotice("");setFailed(false);
  try{await fn();if(reset)setForm(blank);await refresh();setNotice("تم الحفظ وتحديث صفحة الأسعار");}catch{setFailed(true);setNotice("تعذر الحفظ. راجع العدد والسعر والصلاحيات.")}finally{setBusy(false)}
 }
 return <article className="va-panel space-y-3">
  <div><h2 className="font-bold">باقات تصوير الريلز بالعدد</h2><p className="va-muted">جلسة تصوير واحدة بعدد فيديوهات محدد. ليست رصيد ساعات؛ الحجز والدفع بالتنسيق مع الفريق. الباقات المفعّلة تظهر في الأسعار.</p></div>
  {canManage&&<form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={e=>{e.preventDefault();void act(()=>saveReelCountOffer({id:form.id||undefined,name:form.name.trim()||form.count+" ريلز",reelCount:Number(form.count),sessionHours:form.hours?Number(form.hours):null,price:Number(form.price),active:form.active}),true)}}>
   <label>اسم الباقة (اختياري)<input className={field} maxLength={100} value={form.name} onChange={e=>setForm(v=>({...v,name:e.target.value}))} placeholder="مثلاً باقة محتوى"/></label>
   <label>عدد الريلز<input required type="number" min={1} max={1000} className={field} value={form.count} onChange={e=>setForm(v=>({...v,count:e.target.value}))}/></label>
   <label>مدة الجلسة بالساعات (اختياري)<input type="number" min={1} max={24} className={field} value={form.hours} onChange={e=>setForm(v=>({...v,hours:e.target.value}))}/></label>
   <label>السعر الإجمالي (جنيه)<input required type="number" min=".01" max="1000000" step=".01" className={field} value={form.price} onChange={e=>setForm(v=>({...v,price:e.target.value}))}/></label>
   <label className="flex items-center gap-2"><input type="checkbox" checked={form.active} onChange={e=>setForm(v=>({...v,active:e.target.checked}))}/> مفعّلة وظاهرة للعملاء</label>
   <button className="va-primary" disabled={busy}>{form.id?"حفظ التعديلات":"إضافة باقة ريلز"}</button>
   {form.id&&<button type="button" className="va-link-button" onClick={()=>setForm(blank)}>إلغاء التعديل</button>}
  </form>}
  {notice&&<p role="status" className={failed?"text-red-300":"text-green-400"}>{notice}</p>}
  {!loaded&&!failed&&<p className="va-muted">جاري تحميل الباقات…</p>}
  {loaded&&!rows.length&&<p className="va-empty">لا توجد باقات بالعدد حتى الآن.</p>}
  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{rows.map(o=><div key={o.id} className="rounded-lg border border-neutral-800 p-3 space-y-2"><div className="flex items-start justify-between gap-2"><strong>{o.name} · {o.reelCount} ريلز</strong><span className={o.active?"text-green-400 text-xs":"text-neutral-400 text-xs"}>{o.active?"ظاهرة":"متوقفة"}</span></div><p className="text-orange-300 font-semibold">{formatEGP(o.price)}</p><p className="va-muted">{o.sessionHours?o.sessionHours+" ساعة":"المدة بالتنسيق"} · جلسة واحدة</p><div className="flex flex-wrap gap-2">{canManage&&<><button type="button" disabled={busy} className="va-link-button" onClick={()=>setForm({id:o.id,name:o.name,count:String(o.reelCount),hours:o.sessionHours?String(o.sessionHours):"",price:String(o.price),active:o.active})}>تعديل</button><button type="button" disabled={busy} className="va-link-button" onClick={()=>void act(()=>setReelCountOfferActive(o.id,!o.active))}>{o.active?"إيقاف وإخفاء":"تفعيل ونشر"}</button><button type="button" disabled={busy} className="va-link-button text-red-400" onClick={()=>{if(window.confirm("حذف الباقة من الكتالوج؟ بيانات الحجوزات السابقة محفوظة."))void act(()=>deleteReelCountOffer(o.id),form.id===o.id)}}>حذف الباقة</button></>}{canQuotes&&o.active&&<Link className="va-link-button" href={"/admin/quotations?new=1&reelPackage="+encodeURIComponent(o.id)}>إنشاء عرض سعر</Link>}</div></div>)}</div>
 </article>;
}
