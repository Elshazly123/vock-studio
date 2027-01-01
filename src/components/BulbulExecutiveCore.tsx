"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";
import type {Language} from "@/lib/ai-assistant-policy";
import type {GoalView,CoreCommand} from "@/lib/bulbul-core-policy";
import {moduleTitle,type ManagerAlert,type ManagerModule} from "@/lib/studio-manager-policy";

type Task={key:string;module:ManagerModule;severity:ManagerAlert["severity"];status:"open"|"reviewed"|"cleared";occurrences:number;firstSeen:string;lastSeen:string;lastChecked:string;clearedAt:string|null;reviewedAt:string|null;version:number;available:boolean;alert:ManagerAlert|null};
type Daily={day:string;module:ManagerModule;urgent:number;today:number;watch:number;cleared:number;checkedAt:string};
type View={day:string;period:string;asOf:string;goals:GoalView[];tasks:Task[];history:Daily[];unavailable:ManagerModule[];scopes:ManagerModule[];modelCalls:0};
const box="rounded-2xl border border-neutral-800 bg-neutral-950 p-4 sm:p-5";
const label="text-xs text-neutral-400";
const btn="rounded-lg border border-neutral-700 px-3 py-2 text-sm font-semibold text-neutral-200 hover:border-orange-400 disabled:opacity-50";
const titles:Record<string,[string,string]>={
 "booking-review":["طلبات التأكيد","Confirmation requests"],"booking-deposit":["عربون معلق","Pending deposits"],"booking-stale":["طلبات قديمة","Past-date requests"],"booking-trend":["اتجاه الحجوزات","Booking trend"],
 "past-balances":["أرصدة الجلسات السابقة","Past-session balances"],"refund-review":["المرتجعات","Refund review"],"quote-expiry":["عروض قاربت الانتهاء","Expiring quotations"],"quote-expired":["عروض منتهية","Expired quotations"],
 "editing-late":["تسليمات متأخرة","Overdue deliveries"],"editing-today":["تسليمات اليوم","Today's deliveries"],"crm-follow":["متابعات العملاء","Client follow-ups"],"crm-repeat":["فرص إعادة الحجز","Repeat booking"],"work-assignment":["توزيع المهام","Work assignment"],
 "tracking-sample":["عينة التحويل","Conversion sample"],"conversion-drop":["انخفاض التحويل","Conversion drop"],"whatsapp-review":["مراجعة تأكيدات واتساب","WhatsApp confirmation review"],"whatsapp-budget":["ميزانية واتساب","WhatsApp budget"],"health-review":["الأعطال المرصودة","Recorded incidents"]
};
function GoalCard({g,ar,period,busy,save}:{g:GoalView;ar:boolean;period:string;busy:boolean;save:(c:CoreCommand)=>void}){
 const t=(a:string,b:string)=>ar?a:b,fmt=new Intl.NumberFormat(ar?"ar-EG":"en-EG",{maximumFractionDigits:2});
 const [target,setTarget]=useState(g.target===null?"":String(g.target));
 const value=Number(target),valid=/^\d{1,9}$/.test(target)&&Number.isInteger(value)&&value<=100000000&&(g.direction==="max"||value>0);
 const percentage=g.direction==="min"&&g.target&&g.actual!==null?Math.max(0,Math.min(100,g.actual/g.target*100)):null;
 const show=(n:number|null)=>n===null?"—":fmt.format(n)+(g.unit==="EGP"?t(" ج.م"," EGP"):"");
 return <article className="flex min-w-0 flex-col rounded-xl border border-neutral-800 bg-neutral-900/70 p-3">
  <h4 className="min-h-10 text-sm font-semibold text-neutral-100">{g.label}</h4>
  <div className="mt-3 flex flex-wrap items-end justify-between gap-2"><div><p className={label}>{t("الحالي","Actual")}</p><strong className="break-words text-xl tabular-nums text-neutral-50">{show(g.actual)}</strong></div><div><p className={label}>{t("الهدف","Target")}</p><strong className="tabular-nums text-neutral-200">{show(g.target)}</strong></div></div>
  {percentage!==null&&<div className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-800" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percentage)} aria-label={g.label}><div className="h-full rounded-full bg-orange-400" style={{width:percentage+"%"}}/></div>}
  <p className={"mt-3 text-xs "+(g.state==="met"?"text-emerald-300":g.state==="pending"?"text-amber-300":"text-neutral-400")}>{g.state==="met"?t("الهدف محقق حاليًا","Currently on target"):g.state==="pending"?t("الفجوة: ","Gap: ")+show(g.gap):g.state==="unavailable"?t("المصدر غير متاح","Source unavailable"):t("لم تحدد هدفًا بعد","No target set")}</p>
  <form className="mt-auto flex flex-wrap items-end gap-2 pt-3" onSubmit={e=>{e.preventDefault();if(valid)save({action:"goal",key:g.key,target:value,version:g.version,period})}}>
   <label className="min-w-0 flex-1 text-xs text-neutral-300">{t("الهدف الجديد","New target")}<input type="number" min={g.direction==="min"?1:0} max={100000000} step={1} value={target} onChange={e=>setTarget(e.target.value)} className="mt-1 w-full min-w-0 rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100" required/></label>
   <button type="submit" className={btn} disabled={busy||!valid||value===g.target}>{t("حفظ","Save")}</button>
  </form>
 </article>
}
export default function BulbulExecutiveCore({locale}:{locale:Language}){
 const ar=locale==="ar",t=(a:string,b:string)=>ar?a:b;
 const [view,setView]=useState<View|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[historyOpen,setHistoryOpen]=useState(false),[showCleared,setShowCleared]=useState(false);
 const active=useRef(false);
 const execute=useCallback(async(command:CoreCommand)=>{
  if(active.current)return;
  active.current=true;setBusy(true);setError("");
  try{
   const post=(body:CoreCommand)=>fetch("/admin/ai/core",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
   let r=await post(command);
   if(r.ok&&command.action!=="scan")r=await post({action:"scan",locale});
   if(!r.ok){
    if(r.status===403||r.status===409)setView(null);
    setError(r.status===403||r.status===409?(locale==="ar"?"تغيّرت الحالة أو الصلاحية. أعد الفحص.":"State or permission changed. Scan again."):r.status===429?(locale==="ar"?"حد الفحص المؤقت. حاول بعد قليل.":"Temporary limit reached. Try later."):(locale==="ar"?"لم يكتمل الفحص؛ لا تعتمد على آخر قراءة بمفردها.":"Scan did not complete; do not rely on the last reading alone."));
    return;
   }
   const v=await r.json() as View;
   if(v.modelCalls!==0||!Array.isArray(v.tasks)||!Array.isArray(v.goals)||!Array.isArray(v.history)||!Array.isArray(v.scopes))throw Error("core");
   setView(v)
  }catch{setError(locale==="ar"?"تعذر إكمال الفحص.":"Could not complete scan.")}
  finally{active.current=false;setBusy(false)}
 },[locale]);
 useEffect(()=>{
  void execute({action:"scan",locale});
  const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void execute({action:"scan",locale})},300000);
  return ()=>window.clearInterval(timer);
 },[execute,locale]);
 const stamp=(s:string)=>new Intl.DateTimeFormat(ar?"ar-EG":"en-GB",{timeZone:"Africa/Cairo",dateStyle:"medium",timeStyle:"short"}).format(new Date(s));
 const activeTasks=view?.tasks.filter(x=>x.status!=="cleared")??[],clearedTasks=view?.tasks.filter(x=>x.status==="cleared")??[];
 const byPriority={urgent:0,today:1,watch:2};
 const tasks=[...activeTasks,...(showCleared?clearedTasks:[])].sort((a,b)=>Number(a.status==="cleared")-Number(b.status==="cleared")||byPriority[a.severity]-byPriority[b.severity]||a.key.localeCompare(b.key));
 return <section className="space-y-4 rounded-2xl border border-orange-900/60 bg-neutral-950 p-4 sm:p-6" aria-label={t("بلبل المدير العام","Bulbul General Manager")}>
  <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-orange-300">BULBUL / EXECUTIVE</p><h2 className="mt-2 text-2xl font-bold text-neutral-50">{t("غرفة الإدارة","Executive control room")}</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-400">{t("أهداف ومتابعة أولويات من السجل الفعلي. يعاد الفحص كل 5 دقائق أثناء ظهور هذه الصفحة. لا يرسل رسائل أو يغير الأسعار أو الحجوزات.","Goals and tracked priorities from actual records. Scans every 5 minutes while this page is visible. Does not send messages or change prices or bookings.")}</p></div><div className="flex flex-wrap items-center gap-2"><Link href="/admin/bulbul" className={btn}>{t("مركز المهام والقرارات","Operations & decisions")}</Link><button type="button" disabled={busy} className="rounded-xl bg-orange-400 px-4 py-2.5 text-sm font-bold text-black disabled:opacity-50" onClick={()=>void execute({action:"scan",locale})}>{busy?t("جارٍ الفحص…","Scanning…"):t("فحص الآن","Scan now")}</button></div></header>
  {error&&<p role="alert" className="rounded-xl border border-red-800 bg-red-950/30 p-3 text-sm text-red-200">{error}</p>}
  {view&&<>
   <p className={label}>{t("آخر فحص","Last scan")}: {stamp(view.asOf)} · {t("توقيت القاهرة","Cairo time")}</p>
   {!!view.unavailable.length&&<div role="alert" className="rounded-xl border border-amber-800 bg-amber-950/30 p-3 text-sm text-amber-200">{t("مصادر غير متاحة، لن تُغلق أولوياتها تلقائيًا: ","Unavailable sources; their priorities will not be cleared: ")}{view.unavailable.map(m=>moduleTitle(m,locale)).join(ar?"، ":", ")}</div>}
   <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
    {[[t("عالية الأولوية","High priority"),activeTasks.filter(x=>x.available&&x.severity==="urgent").length],[t("تمت مراجعتها وما زالت قائمة","Reviewed, still active"),activeTasks.filter(x=>x.status==="reviewed").length],[t("اختفت من المصدر","Cleared by source"),clearedTasks.length],[t("أهداف محققة الآن","Goals currently met"),view.goals.filter(x=>x.state==="met").length]].map(([name,n])=><div key={String(name)} className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-3"><p className={label}>{name}</p><strong className="mt-2 block text-2xl tabular-nums text-neutral-50">{n}</strong></div>)}
   </div>
   <section className={box}><h3 className="text-lg font-bold text-neutral-50">{t("الأهداف الإدارية","Management goals")} <span className="text-xs font-normal text-neutral-400" dir="ltr">{view.period}</span></h3><p className="mt-1 text-xs leading-5 text-neutral-400">{t("حدد أرقامك بنفسك. صافي التحصيل ليس الربح، وقيمة الحجز أو قبول العرض لا تثبت الدفع. الهدف الشهري لا يعاد تلقائيًا للشهر التالي.","Set your own targets. Cash is not profit; booking value or quote acceptance does not prove payment. Monthly targets do not automatically carry forward.")}</p><div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{view.goals.map(g=><GoalCard key={view.period+g.key+g.version} g={g} ar={ar} period={view.period} busy={busy} save={c=>void execute(c)}/>)}</div>{!view.goals.length&&<p className="mt-3 text-sm text-neutral-400">{t("لا توجد وحدات أهداف مفعلة.","No goal modules enabled.")}</p>}</section>
   <section className={box}><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-lg font-bold text-neutral-50">{t("سجل القرارات والمتابعة","Decision & follow-up log")}</h3><label className="flex items-center gap-2 text-sm text-neutral-300"><input type="checkbox" checked={showCleared} onChange={e=>setShowCleared(e.target.checked)}/>{t("عرض التي اختفت","Show cleared")}</label></div>
   <p className="mt-2 text-xs leading-5 text-neutral-400">{t("تمت المراجعة لا تعني الحل. تختفي الأولوية من القائمة النشطة فقط إذا لم تعد القاعدة تنطبق على مصدر صالح؛ وتعود للمتابعة إن تكررت.","Reviewed does not mean resolved. A priority leaves the active list only when its rule no longer matches a healthy source; recurrence reopens it.")}</p>
   <div className="mt-3 divide-y divide-neutral-800">{tasks.map(task=><article key={task.key} className="py-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className={"text-xs "+(!task.available?"text-neutral-400":task.status==="cleared"?"text-emerald-300":task.severity==="urgent"?"text-red-300":"text-amber-300")}>{!task.available?t("المصدر غير متاح","Source unavailable"):task.status==="cleared"?t("القاعدة لم تعد تنطبق","Rule no longer matches"):task.status==="reviewed"?t("تمت المراجعة • قائمة","Reviewed • active"):task.severity==="urgent"?t("أولوية عالية","High priority"):t("للمتابعة","To review")} · {moduleTitle(task.module,locale)}</p><h4 className="mt-1 font-semibold text-neutral-100">{task.alert?.title??titles[task.key]?.[ar?0:1]??moduleTitle(task.module,locale)}</h4></div><span className={label}>{t("مرات الرصد المنفصلة","Occurrences")}: {task.occurrences}</span></div>
    {task.alert&&task.available&&<p className="mt-2 text-sm leading-6 text-neutral-300">{task.alert.reason}</p>}
    <p className="mt-2 text-xs text-neutral-400">{t("آخر تحقق","Last checked")}: {stamp(task.lastChecked)}{task.clearedAt?" · "+t("اختفت","Cleared")+" "+stamp(task.clearedAt):""}</p>
    <div className="mt-3 flex flex-wrap gap-2">{task.alert&&task.available&&<Link className={btn} href={task.alert.href}>{task.alert.action}</Link>}{task.status==="open"&&task.available&&<button className={btn} disabled={busy} type="button" onClick={()=>void execute({action:"review",key:task.key,version:task.version})}>{t("تمت المراجعة","Mark reviewed")}</button>}</div>
   </article>)}</div>{!tasks.length&&<p className="mt-3 text-sm text-neutral-400">{view.unavailable.length?t("الفحص غير مكتمل.","Scan incomplete."):t("لا توجد أولويات نشطة مرصودة وفق المعايير الحالية.","No active priorities matched the current rules.")}</p>}</section>
   <section className={box}><button type="button" aria-expanded={historyOpen} className="flex w-full flex-wrap items-center justify-between gap-2 text-start text-lg font-bold text-neutral-100" onClick={()=>setHistoryOpen(!historyOpen)}>{t("تقرير آخر 14 يوم (أيام الفحص فقط)","14-day report (scanned days only)")}<span className="text-sm text-orange-300">{historyOpen?t("طي","Collapse"):t("عرض","Expand")}</span></button>
   {historyOpen&&<><p className="mt-2 text-xs text-neutral-400">{t("لكل وحدة آخر قراءة في اليوم وعدد القواعد التي توقفت خلاله. الأيام أو الوحدات غير المفحوصة لا تعامل كصفر.","Each module records its last reading of the day and rules cleared during it. Unscanned days/modules are not treated as zero.")}</p><div className="mt-3 max-h-80 overflow-auto"><table className="w-full min-w-[420px] text-sm"><thead className="text-neutral-400"><tr><th className="p-2 text-start">{t("اليوم / الوحدة","Date / module")}</th><th>{t("عالية","High")}</th><th>{t("اليوم","Today")}</th><th>{t("متابعة","Watch")}</th><th>{t("اختفت","Cleared")}</th></tr></thead><tbody>{view.history.map(h=><tr className="border-t border-neutral-800 text-center" key={h.day+h.module}><td className="p-2 text-start text-neutral-300"><span dir="ltr">{h.day}</span><span className="block text-xs">{moduleTitle(h.module,locale)}</span></td><td className="text-red-300">{h.urgent}</td><td>{h.today}</td><td>{h.watch}</td><td className="text-emerald-300">{h.cleared}</td></tr>)}</tbody></table></div></>}
   </section>
  </>}
  {!view&&!error&&<p role="status" className="text-sm text-neutral-400">{t("جارٍ تحميل المحرك الإداري…","Loading executive engine…")}</p>}
 </section>
}
