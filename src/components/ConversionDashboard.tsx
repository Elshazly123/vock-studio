"use client";
import {useEffect,useState} from "react";
import type {Locale} from "@/lib/i18n";
import {funnel,loadConversionReport} from "@/lib/conversion-actions";
import {conversionRate,type ConversionRow} from "@/lib/conversion-policy";
import {formatEGP} from "@/lib/types";
const labels:Record<string,string>={facebook:"Facebook",instagram:"Instagram",google:"Google",tiktok:"TikTok",whatsapp:"WhatsApp",direct:"Direct",other:"Other"};
export default function ConversionDashboard({locale}:{locale:Locale}){
 const ar=locale==="ar",[days,setDays]=useState(30),[revision,setRevision]=useState(0),[rows,setRows]=useState<ConversionRow[]|null>(null),[error,setError]=useState(false);
 useEffect(()=>{let live=true;setRows(null);setError(false);loadConversionReport(days).then(r=>{if(live)setRows(r)}).catch(()=>{if(live)setError(true)});return()=>{live=false}},[days,revision]);
 const [actions,setActions]=useState<Record<string,number>|null>(null);
 useEffect(()=>{let live=true;setActions(null);funnel(days).then(r=>{if(live)setActions(r)}).catch(()=>{});return()=>{live=false}},[days,revision]);
 const sum=(k:Exclude<keyof ConversionRow,"source">)=>rows?.reduce((a,r)=>a+r[k],0)??0;
 const visits=sum("visits"),confirmedVisits=sum("confirmedVisits");
 const metrics:[string,string,string|number][]=[
 ["visits",ar?"جلسات الزيارة":"Measured visits",visits],
 ["portfolio",ar?"زارت البورتفوليو":"Portfolio visits",sum("portfolio")],
 ["opened",ar?"فتحت الحجز":"Opened booking",sum("opened")],
 ["submitted",ar?"جلسات قدّمت طلب حجز":"Visits with a booking",sum("submittedVisits")],
 ["confirmed",ar?"حجوزات مؤكدة":"Confirmed bookings",sum("confirmed")],
 ["rate",ar?"نسبة التحويل المؤكد":"Confirmed conversion",visits?conversionRate(confirmedVisits,visits)+"%":"—"],
 ["pending",ar?"حجوزات قيد الدفع أو المراجعة":"Pending bookings",sum("pending")],
 ["cancelled",ar?"حجوزات ملغاة":"Cancelled bookings",sum("cancelled")],
 ["value",ar?"قيمة الحجوزات المؤكدة (ليست تحصيلًا)":"Confirmed booking value (not cash collected)",formatEGP(sum("confirmedValue"),locale)],
 ];
 return <section className="space-y-5">
 <header className="flex flex-wrap items-center justify-between gap-3"><h2 className="portfolio-display text-2xl">{ar?"تحويلات الموقع":"Website conversions"}</h2>
 <div className="flex gap-2"><select aria-label={ar?"الفترة":"Period"} value={days} onChange={e=>setDays(Number(e.target.value))} className="rounded border border-neutral-700 bg-neutral-950 px-3 py-2">{[7,30,90].map(d=><option key={d} value={d}>{ar?"آخر "+d+" يوم":"Last "+d+" days"}</option>)}</select><button className="btn-secondary" type="button" onClick={()=>setRevision(r=>r+1)}>{ar?"تحديث":"Refresh"}</button></div></header>
 <p className="text-xs leading-relaxed text-neutral-400">{ar?"النتائج تخص جلسات وافقت على القياس، وليست كل الزوار. المصدر عند بداية الجلسة. الحجز المؤكد مرتبط بالحالة الفعلية الحالية؛ الإلغاء يزيله من المؤكد. لا تشمل الحجوزات اليدوية أو محادثات واتساب غير المرتبطة بالموقع.":"Counts opted-in sessions, not all visitors. Source is recorded at session start. Confirmed conversions use current booking status; cancellations are excluded. Manual bookings and unlinked WhatsApp conversations are not attributed."}</p>
 {error?<p role="alert" className="text-orange-300">{ar?"تعذر تحميل التحليلات. تأكد من تهيئة قاعدة البيانات أو حاول مرة أخرى.":"Analytics unavailable. Check database setup or retry."}</p>:!rows?<p role="status">{ar?"جاري التحميل…":"Loading…"}</p>:<>
 <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{metrics.map(([id,label,value])=><div key={id} className="rounded-lg border border-neutral-800 bg-neutral-900 p-4"><p className="text-xs text-neutral-400">{label}</p><p data-testid={"conversion-"+id} className="mt-2 break-words font-mono text-2xl text-orange-300">{value}</p></div>)}</div>
 {actions&&<div className="grid grid-cols-2 gap-3 md:grid-cols-5">{[["service","خدمات","Services"],["video","طلب تشغيل","Video clicks"],["whatsapp","ضغطات واتساب","WhatsApp"],["package","اختيار باقة","Package"],["receipts","رفع تحويل","Receipts"]].map(([key,a,b])=><div key={key} className="rounded border border-neutral-800 p-4">{ar?a:b}<strong className="block text-xl text-orange-300">{actions[key]??0}</strong></div>)}</div>}
 <div className="overflow-x-auto rounded-lg border border-neutral-800"><table className="w-full min-w-[600px] text-sm"><thead className="bg-neutral-900 text-neutral-400"><tr>{(ar?["المصدر","الزيارات","طلبات الحجز","المؤكد","التحويل"]:["Source","Visits","Bookings","Confirmed","Conversion"]).map(x=><th className="p-3 text-start" key={x}>{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.source} className="border-t border-neutral-800"><td className="p-3">{ar&&r.source==="direct"?"مباشر / غير محدد":ar&&r.source==="other"?"أخرى":labels[r.source]??"Other"}</td><td className="p-3">{r.visits}</td><td className="p-3">{r.bookings}</td><td className="p-3">{r.confirmed}</td><td className="p-3">{conversionRate(r.confirmedVisits,r.visits)}%</td></tr>)}</tbody></table>{!rows.length&&<p className="p-4 text-sm text-neutral-400">{ar?"لا توجد زيارات مقاسة في الفترة دي بعد.":"No measured visits in this period yet."}</p>}</div>
 </>}
 </section>;
}
