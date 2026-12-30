"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";
import BulbulAvatar from "./BulbulAvatar";
import {modulePaths,moduleTitle,type ManagerModule} from "@/lib/studio-manager-policy";
import type {Language} from "@/lib/ai-assistant-policy";
import type {OperationCommand,WorkStatus} from "@/lib/bulbul-operations-policy";

const box="rounded-2xl border border-neutral-800 bg-neutral-950 p-4 sm:p-5";
const sub="text-xs leading-5 text-neutral-400";
const btn="rounded-lg border border-neutral-700 px-3 py-2 text-sm font-semibold text-neutral-200 hover:border-orange-400 disabled:opacity-40";
const primary="rounded-lg bg-orange-400 px-3 py-2 text-sm font-bold text-neutral-950 disabled:opacity-40";
const titles:Record<string,[string,string]>={
 "booking-review":["طلبات التأكيد","Confirmation requests"],"booking-deposit":["عربون معلق","Pending deposits"],"booking-stale":["طلبات قديمة","Past-date requests"],"booking-trend":["اتجاه الحجوزات","Booking trend"],
 "past-balances":["أرصدة الجلسات السابقة","Past-session balances"],"refund-review":["المرتجعات","Refund review"],"quote-expiry":["عروض قاربت الانتهاء","Expiring quotations"],"quote-expired":["عروض منتهية","Expired quotations"],
 "editing-late":["تسليمات متأخرة","Overdue deliveries"],"editing-today":["تسليمات اليوم","Today's deliveries"],"crm-follow":["متابعات العملاء","Client follow-ups"],"crm-repeat":["فرص إعادة الحجز","Repeat booking"],"work-assignment":["توزيع المهام","Work assignment"],
 "tracking-sample":["عينة التحويل","Conversion sample"],"conversion-drop":["انخفاض التحويل","Conversion drop"],"whatsapp-review":["مراجعة تأكيدات واتساب","WhatsApp confirmation review"],"whatsapp-budget":["ميزانية واتساب","WhatsApp budget"],"health-review":["الأعطال المرصودة","Recorded incidents"]
};
type Person={id:string;name:string;allowed:ManagerModule[]};
type Candidate={key:string;module:ManagerModule;severity:"urgent"|"today"|"watch";occurrences:number;version:number;replaceVersion:number|null;lastChecked:string};
type Event={id:string;actorId:string;assigneeId:string;dueDay:string;event:string;createdAt:string};
type Assignment={id:string;taskKey:string;occurrence:number;module:ManagerModule;assigneeId:string;dueDay:string;status:WorkStatus;createdAt:string;updatedAt:string;submittedAt:string|null;version:number;mine:boolean;canComplete:boolean;events:Event[]};
type Run={slot:number;status:string;startedAt:string;finishedAt:string|null;available:number;unavailable:number};
type View={owner:boolean;today:string;scope:ManagerModule[];people:Person[];candidates:Candidate[];assignments:Assignment[];scheduler:null|{configured:boolean;enabled:boolean;version:number|null;policyEnabled:boolean;runs:Run[]}};
const taskName=(key:string,module:ManagerModule,locale:Language)=>titles[key]?.[locale==="ar"?0:1]??moduleTitle(module,locale);
const stateNames:Record<WorkStatus,[string,string]>={assigned:["معتمدة ومكلّف بها","Assigned"],in_progress:["قيد التنفيذ","In progress"],submitted:["بانتظار الاعتماد","Awaiting review"],completed:["تم التحقق والاعتماد","Verified & completed"],cancelled:["تم الإلغاء","Cancelled"]};
const eventNames:Record<string,[string,string]>={approved_assignment:["اعتماد التكليف","Assignment approved"],started:["بدأ التنفيذ","Started"],submitted:["طلب الاعتماد","Submitted"],returned:["إعادة للمراجعة","Returned"],completed:["اعتماد الحل","Completion approved"],cancelled:["إلغاء التكليف","Cancelled"]};
const runNames:Record<string,[string,string]>={running:["جارٍ الفحص","Running"],success:["اكتمل الفحص","Success"],partial:["فحص جزئي","Partial"],failed:["فشل الفحص","Failed"],skipped:["تم التخطي","Skipped"]};
function CandidateCard({item,people,today,locale,busy,send}:{item:Candidate;people:Person[];today:string;locale:Language;busy:boolean;send:(cmd:OperationCommand)=>void}){
 const ar=locale==="ar",t=(a:string,b:string)=>ar?a:b;
 const eligible=people.filter(p=>p.allowed.includes(item.module)),[person,setPerson]=useState(""),[due,setDue]=useState(today);
 const maxDate=new Date(Date.parse(today+"T00:00:00Z")+90*86400000).toISOString().slice(0,10);
 return <article className="min-w-0 rounded-xl border border-neutral-800 bg-neutral-900/60 p-4">
  <p className={"text-xs font-semibold "+(item.severity==="urgent"?"text-red-300":item.severity==="today"?"text-amber-300":"text-neutral-400")}>{moduleTitle(item.module,locale)} · {item.severity==="urgent"?t("أولوية عالية","High priority"):item.severity==="today"?t("اليوم","Today"):t("متابعة","Monitor")}</p>
  <h4 className="mt-2 font-bold text-neutral-50">{taskName(item.key,item.module,locale)}</h4>
  <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();if(person&&due>=today&&due<=maxDate)send({action:"assign",taskKey:item.key,occurrence:item.occurrences,taskVersion:item.version,replaceVersion:item.replaceVersion,assigneeId:person,dueDay:due})}}>
   <label className={sub}>{t("المسؤول","Assignee")}<select value={person} onChange={e=>setPerson(e.target.value)} required className="mt-1 block w-full rounded-lg border border-neutral-700 bg-neutral-950 p-2 text-sm text-neutral-100"><option value="">{t("اختر مسؤولًا","Select assignee")}</option>{eligible.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
   <label className={sub}>{t("موعد التسليم","Due date")}<input className="mt-1 block w-full rounded-lg border border-neutral-700 bg-neutral-950 p-2 text-sm text-neutral-100" type="date" min={today} max={maxDate} value={due} onChange={e=>setDue(e.target.value)} required/></label>
   <button className={primary+" sm:col-span-2"} type="submit" disabled={busy||!eligible.some(p=>p.id===person)||!due||due<today||due>maxDate}>{item.replaceVersion===null?t("اعتماد التكليف","Approve assignment"):t("اعتماد تكليف بديل","Approve replacement")}</button>
  </form>{eligible.length===0&&<p className={sub}>{t("لا يوجد مسؤول بصلاحية مناسبة.","No eligible assignees.")}</p>}
 </article>
}
export default function BulbulOperationsPanel({locale,owner}:{locale:Language;owner:boolean}){
 const ar=locale==="ar",t=(a:string,b:string)=>ar?a:b;
 const [data,setData]=useState<View|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[tab,setTab]=useState<"active"|"history">("active"),[showRuns,setShowRuns]=useState(false);
 const active=useRef(false);
 const execute=useCallback(async(command:OperationCommand)=>{
  if(active.current)return;
  active.current=true;setBusy(true);setError("");
  try{
   const post=(body:OperationCommand)=>fetch("/admin/bulbul/work",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
   let r=await post(command);
   if(r.ok&&command.action!=="view")r=await post({action:"view"});
   if(!r.ok){
    if(r.status===403||r.status===409)setData(null);
    setError(r.status===403||r.status===409?(locale==="ar"?"تغيّرت الصلاحيات أو حالة المهمة. حدّث الصفحة قبل المحاولة.":"Permission or task state changed. Refresh before retrying."):r.status===429?(locale==="ar"?"انتظر قليلًا ثم حدّث.":"Refresh limit reached. Try later."):(locale==="ar"?"تعذر التحديث؛ لا تعتمد على القراءة السابقة.":"Could not refresh; do not rely on stale information."));
    return;
   }
   const next=await r.json() as View;
   if(next.owner!==owner||!Array.isArray(next.assignments)||!Array.isArray(next.candidates))throw Error("view");
   setData(next)
  }catch{setError(locale==="ar"?"تعذر تحميل البيانات.":"Could not load data.")}
  finally{active.current=false;setBusy(false)}
 },[locale,owner]);
 useEffect(()=>{void execute({action:"view"})},[execute]);
 const fmt=(value:string)=>new Intl.DateTimeFormat(ar?"ar-EG":"en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Cairo"}).format(new Date(value));
 const personName=(id:string)=>data?.people.find(p=>p.id===id)?.name??t("عضو سابق أو غير متاح","Unavailable/former member");
 const activeRows=data?.assignments.filter(x=>x.status!=="completed"&&x.status!=="cancelled")??[],past=data?.assignments.filter(x=>x.status==="completed"||x.status==="cancelled")??[];
 const scheduler=data?.scheduler,last=scheduler?.runs[0],stale=!!last&&Date.now()-new Date(last.startedAt).getTime()>3*3600000;
 const action=(id:string,version:number,a:"start"|"submit"|"return"|"complete"|"cancel")=>void execute({action:a,id,version});
 return <section dir={ar?"rtl":"ltr"} className="mx-auto max-w-7xl space-y-5">
  <header className="rounded-2xl border border-orange-900/60 bg-neutral-950 p-5">
   <div className="flex flex-wrap items-start justify-between gap-3"><div className="bulbul-brand-heading"><BulbulAvatar size={82} className="bulbul-portrait" motion="greet"/><div><p className="text-xs font-bold tracking-widest text-orange-300">BULBUL</p><h1 className="text-3xl font-bold text-neutral-50">{owner?t("مركز التشغيل والقرارات","Operations & decisions"):t("مهامي من بلبل","My Bulbul assignments")}</h1><p className="mt-2 max-w-xl text-sm leading-6 text-neutral-300">{owner?t("اعتمد تكليفًا داخليًا من مشكلة مرصودة، راجع الإنجاز وتحقق من المصدر. لا يغيّر بلبل حجزًا أو سعرًا أو دفعة ولا يرسل رسالة.","Approve internal assignments from detected priorities, review completion and verify the source. Bulbul never changes bookings, prices, payments or sends messages."):t("العمل المعتمد المكلّف به لك فقط. حدّث الحالة بعد بدء العمل ثم أرسل للمالك للمراجعة.","Only approved work assigned to you. Start the task, then submit it for the owner's review.")}</p></div></div><button type="button" className={btn} disabled={busy} onClick={()=>void execute({action:"view"})}>{busy?t("جارٍ التحديث…","Refreshing…"):t("تحديث","Refresh")}</button></div>
  </header>
  {error&&<p role="alert" className="rounded-xl border border-red-800 bg-red-950/30 p-4 text-sm text-red-200">{error}</p>}
  {data&&<>
   {owner&&scheduler&&<section className={box}>
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-bold text-neutral-50">{t("الفحص المستقل","Background scan")}</h2><p className={sub}>{t("كل ساعتين وفق الجدولة الخارجية. بدون استدعاءات لنموذج AI. آخر تشغيل فعلي يحدد حالة النظام، وليس المفتاح وحده.","Every two hours via the external scheduler. No AI model calls. Real run history determines status, not the switch alone.")}</p></div><button className={scheduler.enabled?btn:primary} disabled={busy||scheduler.version===null||(!scheduler.enabled&&(!scheduler.configured||!scheduler.policyEnabled))} type="button" onClick={()=>scheduler.version!==null&&void execute({action:"toggle",enabled:!scheduler.enabled,version:scheduler.version})}>{scheduler.enabled?t("إيقاف الفحص المستقل","Pause background scans"):t("السماح بالفحص المستقل","Allow background scans")}</button></div>
    <div className="mt-4 grid gap-3 sm:grid-cols-3">
     <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3"><p className={sub}>{t("مفتاح التطبيق","App switch")}</p><strong className="mt-2 block text-lg text-neutral-100">{scheduler.enabled&&scheduler.policyEnabled?t("مسموح","Allowed"):t("متوقف","Paused")}</strong></div>
     <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3"><p className={sub}>{t("إعداد المصادقة","Authentication config")}</p><strong className="mt-2 block text-lg text-neutral-100">{scheduler.configured?t("مهيأ","Configured"):t("غير مهيأ","Not configured")}</strong></div>
     <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3"><p className={sub}>{t("آخر تشغيل فعلي","Last actual run")}</p><strong className={"mt-2 block text-lg "+(last?.status==="success"&&!stale?"text-emerald-300":"text-amber-300")}>{last?(runNames[last.status]?.[ar?0:1]??last.status)+(stale?t(" · قديم"," · stale"):""):t("لا توجد نتيجة بعد","No run yet")}</strong>{last&&<p className={sub}>{fmt(last.startedAt)}</p>}</div>
    </div>
    {last&&<div className="mt-3"><button className={btn} type="button" onClick={()=>setShowRuns(!showRuns)} aria-expanded={showRuns}>{t("سجل التشغيل","Run history")}</button>{showRuns&&<ul className="mt-3 divide-y divide-neutral-800">{scheduler.runs.map(r=><li className="flex flex-wrap justify-between gap-2 py-2 text-sm" key={r.slot}><span>{fmt(r.startedAt)}</span><span>{runNames[r.status]?.[ar?0:1]??r.status} · {t("مصادر سليمة","Available")}: {r.available} / {t("غير متاحة","Unavailable")}: {r.unavailable}</span></li>)}</ul>}</div>}
   </section>}
   <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[[t("المهام النشطة","Active assignments"),activeRows.length],[t("متأخرة","Overdue"),activeRows.filter(x=>x.dueDay<data.today).length],[t("بانتظار الاعتماد","Awaiting approval"),activeRows.filter(x=>x.status==="submitted").length],[t("مكتملة في أحدث السجل","Completed in recent history"),past.filter(x=>x.status==="completed").length]].map(([title,n])=><div className={box} key={String(title)}><p className={sub}>{title}</p><strong className="mt-2 block text-2xl tabular-nums text-neutral-100">{n}</strong></div>)}</div>
   {owner&&<section className={box}><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold text-neutral-50">{t("توصيات جاهزة للتكليف","Recommendations ready for assignment")}</h2><Link href="/admin/ai" className={btn}>{t("فحص المصادر الآن","Scan sources now")}</Link></div><p className="mt-2 text-sm text-neutral-400">{t("التكليف لا يغيّر سجلات التشغيل. يتم اختيار مسؤول من أصحاب الصلاحية، ويُسجل اعتمادك.","Assignment does not modify business records. Choose an eligible responsible person; your approval is recorded.")}</p>
    <div className="mt-4 grid gap-3 lg:grid-cols-2">{data.candidates.map(c=><CandidateCard key={c.key+":"+c.occurrences+":"+c.version+":"+c.replaceVersion} item={c} people={data.people} today={data.today} locale={locale} busy={busy} send={c=>void execute(c)}/>)}</div>{!data.candidates.length&&<p className="mt-3 text-sm text-neutral-400">{t("لا توجد توصيات جديدة صالحة للتكليف. راجع آخر فحص.","No new eligible recommendations. Review the last scan.")}</p>}
   </section>}
   <section className={box}><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold text-neutral-50">{t("المهام والمتابعة","Assignments & follow-up")}</h2><div className="flex gap-2"><button type="button" aria-pressed={tab==="active"} className={tab==="active"?primary:btn} onClick={()=>setTab("active")}>{t("نشطة","Active")}</button><button type="button" aria-pressed={tab==="history"} className={tab==="history"?primary:btn} onClick={()=>setTab("history")}>{t("السجل","History")}</button></div></div>
    <div className="mt-4 divide-y divide-neutral-800">{(tab==="active"?activeRows:past).map(w=><article key={w.id} className="py-4 first:pt-0"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold text-orange-300">{moduleTitle(w.module,locale)} · {stateNames[w.status][ar?0:1]}</p><h3 className="mt-1 text-lg font-bold text-neutral-100">{taskName(w.taskKey,w.module,locale)}</h3>{owner&&<p className={sub}>{t("المسؤول","Assignee")}: {personName(w.assigneeId)}</p>}</div><p className={w.dueDay<data.today&&tab==="active"?"text-sm text-red-300":sub}>{t("الموعد","Due")}: <span dir="ltr">{w.dueDay}</span></p></div>
      {w.status==="submitted"&&owner&&<p className="mt-2 text-xs text-amber-200">{w.canComplete?t("أكدت قراءة حديثة بعد طلب الاعتماد أن القاعدة لم تعد تنطبق.","A fresh post-submission source read confirmed that the rule no longer matches."):t("لم يثبت الحل بعد. افحص المصدر أو أعد المهمة؛ لا يمكن اعتماد الإنجاز دون تحقق.","Resolution is not verified. Scan the source or return the task; completion cannot be approved without verification.")}</p>}
      {tab==="active"&&<div className="mt-3 flex flex-wrap gap-2"><Link className={btn} href={modulePaths[w.module]}>{t("فتح القسم","Open module")}</Link>
       {w.mine&&w.status==="assigned"&&<button type="button" className={primary} disabled={busy} onClick={()=>action(w.id,w.version,"start")}>{t("بدء التنفيذ","Start work")}</button>}
       {w.mine&&w.status==="in_progress"&&<button type="button" className={primary} disabled={busy} onClick={()=>action(w.id,w.version,"submit")}>{t("إرسال للمراجعة","Submit for review")}</button>}
       {owner&&w.status==="submitted"&&<><button type="button" className={primary} disabled={busy||!w.canComplete} onClick={()=>action(w.id,w.version,"complete")}>{t("اعتماد الإنجاز","Approve completion")}</button><button type="button" className={btn} disabled={busy} onClick={()=>action(w.id,w.version,"return")}>{t("إعادة للتنفيذ","Return to work")}</button><Link href="/admin/ai" className={btn}>{t("فحص الحل","Verify source")}</Link></>}
       {owner&&<button type="button" className={btn} disabled={busy} onClick={()=>action(w.id,w.version,"cancel")}>{t("إلغاء التكليف","Cancel assignment")}</button>}
      </div>}
      {owner&&w.events.length>0&&<details className="mt-3 text-xs text-neutral-400"><summary className="cursor-pointer font-semibold text-neutral-300">{t("سجل القرارات","Decision log")}</summary><ul className="mt-2 space-y-2">{w.events.map(e=><li key={e.id}>{fmt(e.createdAt)} · {eventNames[e.event]?.[ar?0:1]??e.event} · {personName(e.actorId)} · {t("المسؤول","Assignee")}: {personName(e.assigneeId)} · {e.dueDay}</li>)}</ul></details>}
    </article>)}</div>{!(tab==="active"?activeRows:past).length&&<p className="mt-4 text-sm text-neutral-400">{t("لا توجد مهام في هذا القسم.","No assignments in this view.")}</p>}
   </section>
  </>}
  {!data&&!error&&<p role="status" className="text-sm text-neutral-400">{t("جارٍ التحميل…","Loading…")}</p>}
 </section>
}

