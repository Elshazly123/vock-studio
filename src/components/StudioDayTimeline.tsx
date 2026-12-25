"use client";
import {useEffect,useState} from "react";
import {studioDaySchedule} from "@/lib/admin-actions";
import {clock} from "@/lib/package-choice";
import {DAILY_SLOTS} from "@/lib/types";
type Data=Awaited<ReturnType<typeof studioDaySchedule>>;
const style:Record<string,string>={booked:"border-green-700 bg-green-950/50 text-green-200",turnover:"border-amber-700 bg-amber-950/50 text-amber-200",closed:"border-red-800 bg-red-950/40 text-red-200",available:"border-neutral-700 bg-neutral-900 text-neutral-100",past:"border-neutral-800 bg-neutral-950 text-neutral-500"};
export default function StudioDayTimeline({date,ar,refresh}:{date:string;ar:boolean;refresh:number}){
 const t=(a:string,b:string)=>ar?a:b;
 const [setId,setSetId]=useState(""),[data,setData]=useState<Data|null>(null),[error,setError]=useState(false),[revision,setRevision]=useState(0),[allHours,setAllHours]=useState(false);
 useEffect(()=>{
  let live=true;setData(null);setError(false);
  studioDaySchedule(date,setId||undefined).then(r=>{if(live)setData(r)}).catch(()=>{if(live)setError(true)});
  return()=>{live=false};
 },[date,setId,refresh,revision]);
 const labels:Record<string,string>={booked:t("محجوز","Booked"),turnover:t("تجهيز","Turnover"),closed:t("مغلق","Closed"),available:t("متاح","Available"),past:t("فات","Past")};
 return <section className="rounded border border-neutral-800 bg-neutral-950/50 p-4 space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{t("الإشغال بالساعة","Hourly occupancy")} · {date}</h3><button type="button" className="btn-secondary" onClick={()=>setRevision(x=>x+1)}>{t("تحديث الإتاحة","Refresh availability")}</button></div>
  <div className="flex flex-wrap gap-2 items-center">
   <select aria-label={t("إغلاقات اللوكيشن","Set closures")} className="rounded border border-neutral-700 bg-neutral-900 p-2 text-sm" value={setId} onChange={e=>setSetId(e.target.value)} disabled={!data}>
    <option value="">{t("كل الاستوديو — الإغلاقات العامة","Whole studio — global closures")}</option>
    {data?.sets.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
   </select>
   <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={allHours} onChange={e=>setAllHours(e.target.checked)}/>{t("كل ساعات اليوم","All 24 hours")}</label>
  </div>
  <p className="text-xs text-neutral-400">{t("الإشغال وساعة التجهيز مشتركان بين كل اللوكيشنز. اختر لوكيشن لمراعاة إغلاقه الخاص. الخانات المتاحة تعني إتاحة ساعة واحدة وليست ضمانًا لمدة أطول. خارج ساعات الحجز الإلكتروني يُتاح التسجيل الإداري فقط.","Occupancy and turnover are shared across sets. Select a set for its own closures. Available cells indicate one-hour availability, not a guarantee for longer sessions. Hours outside the online schedule are for manual bookings.")}</p>
  {error?<p role="alert" className="text-red-300">{t("تعذر تحميل الإشغال. جرّب التحديث.","Could not load occupancy. Refresh to retry.")} {setId&&<button type="button" className="underline" onClick={()=>setSetId("")}>{t("الرجوع لكل الاستوديو","Reset set")}</button>}</p>:!data?<p role="status">{t("جاري التحميل...","Loading…")}</p>:<>
   {data.truncated&&<p role="alert" className="text-amber-300">{t("أعداد الطلبات الظاهرة جزئية؛ الإشغال المؤكد كامل.","Request counts are partial; confirmed occupancy is complete.")}</p>}
   <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">{data.slots.filter(s=>allHours||DAILY_SLOTS.includes(s.time)||s.reason==="booked"||s.reason==="turnover").map(s=><div key={s.time} className={"rounded border p-2 text-xs "+style[s.reason]}><strong className="block text-sm">{clock(s.time,ar)}</strong><span>{labels[s.reason]}</span>{s.requests>0&&<span className="mt-1 block text-orange-300">{s.requests} {t("طلب غير مؤكد","unconfirmed")}</span>}</div>)}</div>
   <p className="text-xs text-neutral-400">{t("الطلبات غير المؤكدة لا تمنع الحجز. آخر تحديث:","Unconfirmed requests do not block booking. Checked:")} {new Date(data.checkedAt).toLocaleTimeString(ar?"ar-EG":"en-GB",{timeZone:"Africa/Cairo",hour:"2-digit",minute:"2-digit"})}</p>
  </>}
 </section>;
}
