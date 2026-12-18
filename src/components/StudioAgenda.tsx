"use client";
import {useState,useEffect} from "react";
import {formatInTimeZone} from "date-fns-tz";
import {studioAgenda} from "@/lib/admin-actions";
import {formatEGP} from "@/lib/types";
import {clock} from "@/lib/package-choice";
const shift=(day:string,n:number)=>new Date(Date.parse(day+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
const today=()=>formatInTimeZone(new Date(),"Africa/Cairo","yyyy-MM-dd");
type Data=Awaited<ReturnType<typeof studioAgenda>>;
export default function Agenda({ar}:{ar:boolean}){
 const [start,setStart]=useState(today),[phone,setPhone]=useState(""),[search,setSearch]=useState("");
 const [data,setData]=useState<Data|null>(null),[err,setErr]=useState(false),[refresh,reload]=useState(0);
 const t=(a:string,b:string)=>ar?a:b;
 useEffect(()=>{
  let current=true;setErr(false);setData(null);
  studioAgenda(start,phone).then(result=>{if(current)setData(result)}).catch(()=>{if(current)setErr(true)});
  return ()=>{current=false};
 },[phone,start,refresh]);
 const rows=data?.rows??[], confirmed=rows.filter(b=>b.status==="confirmed");
 const money=(key:"price"|"net"|"due")=>formatEGP(confirmed.reduce((s,b)=>s+b[key],0),ar?"ar":"en");
 const days=phone?Array.from(new Set(rows.map(r=>r.date))):Array.from({length:7},(_,i)=>shift(start,i));
 return <section className="space-y-5 py-6">
  <div className="flex flex-wrap items-center gap-3">
   <h2 className="text-xl font-bold">{phone?t("سجل العميل","Customer history"):t("جدول الاستوديو","Studio schedule")}</h2>
   <button className="btn-secondary" onClick={()=>reload(i=>i+1)}>{t("تحديث","Refresh")}</button>
  </div>
  <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setPhone(search.trim())}}>
   <input type="tel" required pattern="01[0125][0-9]{8}" className="rounded bg-neutral-900 p-3" value={search} onChange={e=>setSearch(e.target.value)} placeholder={t("رقم موبايل العميل","Customer mobile")} aria-label={t("رقم العميل","Customer mobile")}/>
   <button className="btn-secondary">{t("سجل العميل","Find customer")}</button>
   {phone&&<button type="button" className="btn-primary" onClick={()=>{setPhone("");setSearch("")}}>{t("رجوع للأسبوع","Back to week")}</button>}
  </form>
  {!phone&&<div className="flex flex-wrap gap-2">
  <button className="btn-secondary" onClick={()=>setStart(shift(start,-7))}>{t("الأسبوع السابق","Previous week")}</button>
  <input type="date" aria-label={t("بداية الأسبوع","Start date")} value={start} className="rounded bg-neutral-900 p-2" onChange={e=>{if(/^\d{4}-\d{2}-\d{2}$/.test(e.target.value))setStart(e.target.value)}}/>
  <button className="btn-secondary" onClick={()=>setStart(today())}>{t("اليوم","Today")}</button>
  <button className="btn-secondary" onClick={()=>setStart(shift(start,7))}>{t("الأسبوع التالي","Next week")}</button></div>}
  {err?<p role="alert">{t("تعذر التحميل، اضغط تحديث","Could not load. Please refresh.")}</p>:!data?<p role="status">…</p>:<>
  {data.truncated&&<p role="alert">{t("أول ٣٠٠ سجل فقط. الإجماليات جزئية.","Only 300 rows shown. Totals are partial.")}</p>}
  <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">{[
   [t("جلسات مؤكدة","Confirmed"),confirmed.length],
   [t("ساعات التصوير","Hours"),confirmed.reduce((s,b)=>s+b.tierHours,0)],
   [t("قيمة المؤكد","Booked"),money("price")],
   [t("صافي المسجل","Recorded net"),money("net")],
   [t("المتبقي","Balance"),money("due")]
  ].map(([label,val])=><div key={label} className="rounded border border-neutral-800 bg-neutral-900 p-4"><p className="text-sm text-neutral-300">{label}</p><strong className="text-xl text-orange-300">{val}</strong></div>)}</div>
  <p className="text-sm text-neutral-400">{t("الأرقام تخص الحجوزات المؤكدة حسب تاريخ الجلسة. صافي المسجل هو الدفعات المسجلة بعد خصم المبالغ المستردة.","Confirmed sessions by session date. Net includes recorded payments less refunds.")}</p>
  {!days.length&&<p>{t("مفيش حجوزات بالرقم ده","No bookings for this number")}</p>}
  {days.map(d=><details key={d} open className="rounded border border-neutral-800 p-4">
   <summary className="cursor-pointer font-bold">{new Date(d).toLocaleDateString(ar?"ar-EG":"en-GB",{weekday:"long",month:"short",day:"numeric",year:"numeric",timeZone:"UTC"})} · {rows.filter(b=>b.date===d).length}</summary>
   {rows.filter(b=>b.date===d).map(b=><div className="mt-3 grid gap-2 border-t border-neutral-800 pt-3 text-sm md:grid-cols-4" key={b.id}>
    <div>{clock(b.startTime,ar)} – {clock(b.startTime,ar,b.tierHours)}
    {b.status==="confirmed"&&<p className="text-neutral-400">{t("تجهيز لحد ","Reset until ")}{clock(b.startTime,ar,b.tierHours+1)}</p>}</div>
    <button className="text-start underline" onClick={()=>{setSearch(b.customerPhone);setPhone(b.customerPhone)}}>{b.customerName} · {b.customerPhone}</button>
    <span>{b.set.name} · {b.category.label}</span>
    <span className={b.status==="confirmed"?"text-green-300":"text-orange-300"}>{b.status==="confirmed"?t("مؤكد","Confirmed"):b.status==="cancelled"?t("ملغي","Cancelled"):b.status==="pending_verification"?t("مراجعة التحويل","Review transfer"):t("انتظار العربون","Awaiting deposit")}</span>
   </div>)}
  </details>)}</>}
 </section>;
}
