"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {managerTopics,type Language,type ManagerTopic} from "@/lib/ai-assistant-policy";
import {moduleTitle,type ManagerReport,type ManagerAlert} from "@/lib/studio-manager-policy";
import Link from "next/link";
import BulbulExecutiveCore from "./BulbulExecutiveCore";
import BulbulAvatar from "./BulbulAvatar";

const priorityStyles:Record<ManagerAlert["severity"],string>={urgent:"border-red-800/80 bg-red-950/25 text-red-300",today:"border-orange-700/70 bg-orange-950/30 text-orange-200",watch:"border-neutral-700 bg-neutral-900 text-neutral-300"};
export default function StudioManagerPanel({locale,enabled,topics,owner}:{locale:Language;enabled:boolean;topics:string[];owner:boolean}){
 const ar=locale==="ar",t=(a:string,b:string)=>ar?a:b;
 const available=managerTopics.filter(k=>topics.includes(k));
 const initial=available.includes("overview")?"overview":available[0];
 const [selected,setSelected]=useState<ManagerTopic|undefined>(initial),[report,setReport]=useState<ManagerReport|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const active=useRef(false);
 const load=useCallback(async(topic:ManagerTopic)=>{
  if(active.current||!enabled)return;active.current=true;setBusy(true);setSelected(topic);setReport(null);setError("");
  try{
   const r=await fetch("/admin/ai/ask",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({locale,topic}),cache:"no-store"});
   if(!r.ok){setError(r.status===403||r.status===409?(locale==="ar"?"تغيّرت الصلاحيات أو الجلسة. أعد تحميل الصفحة.":"Permissions or session changed. Reload this page."):r.status===429?(locale==="ar"?"وصلت لحد التحديث المؤقت. انتظر قليلًا.":"Temporary refresh limit reached. Try later."):(locale==="ar"?"تعذّر تحميل التقرير. حاول مرة أخرى.":"Could not load report. Try again."));return}
   const next=await r.json() as ManagerReport;
   if(next.topic!==topic||next.mode!=="local"||next.modelCalls!==0||!Array.isArray(next.sections)||!Array.isArray(next.alerts)||!Array.isArray(next.unavailable))throw Error("report");
   setReport(next)
  }catch{setError(locale==="ar"?"تعذّر تحميل التقرير. حاول مرة أخرى.":"Could not load report. Try again.")}finally{active.current=false;setBusy(false)}
 },[enabled,locale]);
 useEffect(()=>{if(enabled&&initial)void load(initial)},[enabled,initial,load]);
 const priorities=report?{urgent:report.alerts.filter(a=>a.severity==="urgent").length,today:report.alerts.filter(a=>a.severity==="today").length,watch:report.alerts.filter(a=>a.severity==="watch").length}:null;
 const label=(s:ManagerAlert["severity"])=>s==="urgent"?t("أولوية عالية","High priority"):s==="today"?t("يُراجع اليوم","Review today"):t("للمتابعة","Monitor");
 const card="rounded-2xl border border-neutral-800 bg-neutral-950 p-4 sm:p-5";
 return <section dir={ar?"rtl":"ltr"} className="mx-auto min-w-0 max-w-7xl space-y-5">
  <header className="rounded-2xl border border-orange-900/60 bg-neutral-950 p-5 sm:p-7">
   <div className="flex flex-wrap items-start justify-between gap-4"><div className="bulbul-brand-heading"><BulbulAvatar size={96} className="bulbul-portrait" motion="greet"/><div><h1 className="text-3xl font-bold text-neutral-50 sm:text-4xl">{t("بلبل | مدير VOCK","Bulbul | Studio Manager")}</h1><p className="mt-2 text-sm leading-6 text-neutral-300">{t("مركز قرار تشغيلي من سجلات الاستوديو: أولويات، مؤشرات وتوصيات قابلة للمراجعة.","Operational decision centre using studio records: priorities, metrics and recommendations for review.")}</p></div></div>{owner&&<Link href="/admin/ai/settings" className="va-link-button">{t("الصلاحيات والسجل","AI controls & audit")}</Link>}</div>
   <div className="mt-5 flex flex-wrap items-center gap-3 text-xs text-neutral-300"><span className="rounded-full border border-emerald-800 bg-emerald-950/30 px-3 py-1.5 text-emerald-300">{t("بيانات الموقع مباشرة","Direct site data")}</span><span>{t("تحليل بالقواعد · لا طلبات لنموذج خارجي","Rule-based analysis · no external model calls")}</span><span>{t("القرارات بيد المالك","Owner makes decisions")}</span>{!owner&&<span className="text-amber-300">{t("مدير مخول · صلاحية قراءة محدودة","Delegated manager · limited read access")}</span>}{owner&&<span>{t("للاستشارة المحادثية استخدم بلبل أسفل الشاشة.","Use Bulbul below for conversational advice.")}</span>}</div>
  </header>
  {owner&&enabled&&available.includes("overview")&&<BulbulExecutiveCore locale={locale}/>}
  {!enabled||!available.length?<div className={card} role="status">{owner?t("المدير أو جميع وحداته متوقفة. عدّل الصلاحيات من صفحة التحكم.","The manager or all its modules are disabled. Review permissions in controls."):t("المدير أو جميع الوحدات المسموح بها متوقفة. راجع المالك.","The manager or all permitted modules are disabled. Contact the owner.")}</div>:<>
   <div className={card}><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2" role="group" aria-label={t("وحدات التقرير","Report modules")}>{available.map(topic=><button type="button" key={topic} aria-pressed={selected===topic} disabled={busy} onClick={()=>void load(topic)} className={("rounded-xl border px-3 py-2.5 text-sm font-semibold disabled:opacity-60 ")+(selected===topic?"border-orange-400 bg-orange-950/40 text-orange-200":"border-neutral-700 bg-neutral-900 text-neutral-200 hover:border-orange-400")}>{moduleTitle(topic,locale)}</button>)}</div><button type="button" disabled={busy||!selected} onClick={()=>selected&&void load(selected)} className="rounded-xl bg-orange-400 px-4 py-2.5 text-sm font-bold text-black disabled:opacity-50">{t("تحديث التقرير","Refresh report")}</button></div>
   {report&&<p className="mt-3 text-xs text-neutral-400">{t("تمت القراءة","Read at")}: {new Intl.DateTimeFormat(ar?"ar-EG":"en-GB",{timeZone:"Africa/Cairo",dateStyle:"medium",timeStyle:"short"}).format(new Date(report.asOf))} · {t("توقيت القاهرة","Cairo time")}</p>}
   </div>
   {busy&&<p role="status" className={card}>{t("جارٍ مراجعة بيانات الاستوديو…","Checking studio records…")}</p>}
   {error&&<p role="alert" className="rounded-xl border border-red-800 bg-red-950/30 p-4 text-sm text-red-200">{error}</p>}
   {report&&priorities&&<div aria-live="polite" className="space-y-5">
    {report.unavailable.length>0&&<div role="alert" className="rounded-xl border border-amber-800 bg-amber-950/30 p-4 text-sm text-amber-200"><strong>{t("بيانات غير متاحة مؤقتًا","Some data is unavailable")}</strong><p className="mt-1">{report.unavailable.map(m=>moduleTitle(m,locale)).join(ar?"، ":", ")} — {t("لم تُعامل القيم الناقصة كصفر. أعد التحديث قبل اتخاذ قرار.","Missing values were not treated as zero. Refresh before deciding.")}</p></div>}
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{(["urgent","today","watch"] as const).map(k=><div key={k} className={"rounded-xl border p-4 "+priorityStyles[k]}><p className="text-sm">{label(k)}</p><strong className="mt-2 block text-3xl tabular-nums">{priorities[k]}</strong></div>)}</div>
    <section className={card}><h2 className="text-xl font-bold text-neutral-50">{t("أولويات العمل","Action priorities")}</h2><p className="mt-2 text-sm text-neutral-400">{t("المراجعة يدوية؛ الروابط تفتح الأقسام الأصلية ولا تغيّر أي حجز أو حساب أو ترسل رسالة.","Review manually. Links open existing modules without changing records or sending messages.")}</p>
     {report.alerts.length?<div className="mt-4 divide-y divide-neutral-800">{report.alerts.map(a=><article key={a.id} className="py-4 first:pt-1"><div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><span className={"inline-flex rounded-full border px-2 py-1 text-xs font-semibold "+priorityStyles[a.severity]}>{label(a.severity)}</span><h3 className="mt-2 text-lg font-semibold text-neutral-50">{a.title}</h3></div><span className="text-xs text-neutral-400">{moduleTitle(a.module,locale)}</span></div><p className="mt-2 text-sm leading-6 text-neutral-300">{a.reason}</p><Link href={a.href} className="mt-3 inline-flex max-w-full rounded-lg border border-orange-800/80 px-3 py-2 text-sm font-semibold text-orange-200 hover:border-orange-400">{a.action}</Link></article>)}</div>:<p className="mt-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4 text-sm text-neutral-300">{report.unavailable.length||!report.sections.length?t("لا يمكن الحكم على الحالة من البيانات المتاحة فقط.","There is not enough available data to assess priorities."):t("لم تُرصد أولويات بالمعايير الحالية. هذا لا يعني غياب كل المشكلات.","No priorities matched the current rules. This does not mean there are no problems.")}</p>}
    </section>
    {report.sections.length===0&&<div className={card}>{t("لا توجد وحدات بيانات متاحة ضمن صلاحية التقرير الحالية.","No data modules are available within the current report scope.")}</div>}
    <div className="grid min-w-0 gap-4 xl:grid-cols-2">{report.sections.map(s=><section key={s.module} className={card} data-manager-module={s.module}><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold text-neutral-50">{s.title}</h2><Link href={s.href} className="text-xs font-semibold text-orange-300 underline">{t("فتح القسم","Open module")}</Link></div><p className="mt-2 min-h-12 text-xs leading-5 text-neutral-400">{s.description}</p><div className="mt-4 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">{s.metrics.map(m=><div key={m.label} className="min-w-0 rounded-xl border border-neutral-800 bg-neutral-900 p-3"><p className="text-xs leading-5 text-neutral-400">{m.label}</p><p className="mt-2 break-words text-lg font-bold tabular-nums text-neutral-100">{m.value}</p></div>)}</div></section>)}</div>
   </div>}
  </>}
 </section>
}


