"use client";
import {useEffect,useState} from "react";
import {loadStudioHealth} from "@/lib/health-actions";
const cairo=(date:string)=>new Date(date).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"});
export default function StudioHealth(){
 const [report,set]=useState<Awaited<ReturnType<typeof loadStudioHealth>>|null>(null),[failure,fail]=useState(false),[busy,loading]=useState(false),[rev,refresh]=useState(0);
 useEffect(()=>{let live=true;loading(true);fail(false);loadStudioHealth().then(r=>{if(live)set(r)}).catch(()=>{if(live)fail(true)}).finally(()=>{if(live)loading(false)});return()=>{live=false}},[rev]);
 return <section dir="rtl" className="space-y-5 py-6">
 <header className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-black">حالة النظام</h2><p className="mt-2 text-sm text-neutral-400">فحص مباشر للحجوزات والرصيد والتحصيل، وسجل الأعطال خلال آخر ٧ أيام.</p></div><button className="btn-secondary" disabled={busy} onClick={()=>refresh(i=>i+1)}>{busy?"جاري الفحص…":"فحص الآن"}</button></header>
 {failure&&<div role="alert" className="rounded border border-red-800 p-4">تعذر تحميل الفحص. راجع اتصال قاعدة البيانات وسجل التشغيل في Vercel. لو النظام متوقف بالكامل قد لا تتاح لوحة الحالة.</div>}
 {report&&<><p className="text-xs text-neutral-400">آخر فحص: {cairo(report.at)} · {report.elapsed} ms · {report.db?"اتصال قاعدة البيانات متاح":"تعذر الاتصال"}</p>
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{report.checks.map(c=><article key={c.id} className="rounded-lg border border-neutral-800 bg-neutral-900/60 p-5"><div className="flex justify-between gap-2"><h3 className="font-bold">{c.title}</h3><span className={c.state==="ok"?"text-green-300":c.state==="error"?"text-red-300":"text-amber-300"}>{c.state==="ok"?"سليم":c.state==="error"?"مشكلة":c.state==="warning"?"متابعة":"غير معروف"}</span></div><strong className="mt-3 block text-2xl">{c.count??"—"}</strong><p className="mt-2 text-sm text-neutral-400">{c.state==="ok"?"لم يظهر خلل في الفحص ده":c.detail}</p></article>)}</div>
 <h3 className="text-xl font-bold">سجل الأعطال التقنية</h3>
 <p className="text-sm text-neutral-400">السبب المعروض تصنيف فني للخطأ. الأعطال المتكررة في نفس الساعة بتتجمع. تفاصيل السبب النهائي قد تحتاج سجل Vercel. الطلبات المرفوضة طبيعيًا مش أعطال.</p>
 {!report.logAvailable?<p className="text-amber-300">سجل الأعطال غير متاح حاليًا.</p>:!report.incidents.length?<p className="rounded border border-neutral-800 p-4">لا توجد أعطال مسجلة في آخر ٧ أيام.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm"><thead><tr className="border-b border-neutral-700 text-start"><th>آخر ظهور</th><th>الجزء</th><th>الكود</th><th>عدد المرات</th><th>السبب والخطوة المقترحة</th></tr></thead><tbody>{report.incidents.map(i=><tr key={i.hour+i.operation+i.code} className="border-b border-neutral-800"><td>{cairo(i.lastSeen)}</td><td dir="ltr">{i.operation}</td><td>{i.code}</td><td>{i.hits}</td><td className="p-3">{i.explanation[0]}<p className="text-neutral-400">{i.explanation[1]}</p></td></tr>)}</tbody></table></div>}
 </>}
 </section>;
}
