"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import type {SessionPayload} from "@/lib/auth";
import type {Locale} from "@/lib/i18n";
import {adminNavigation} from "@/lib/admin-navigation";
import {searchAdmin,loadOperationsNotifications} from "@/lib/admin-operations";
type Search=Awaited<ReturnType<typeof searchAdmin>>;
type Notifications=Awaited<ReturnType<typeof loadOperationsNotifications>>;
const tasks=[
 {key:"walletExpiry",ar:"باقات ساعات تنتهي خلال 7 أيام",en:"Hours balances expiring in 7 days",href:"/admin?section=hours&task=expiry"},
 {key:"review",ar:"مراجعة تحويلات العربون",en:"Review deposit transfers",href:"/admin?section=bookings&task=review"},
 {key:"deposit",ar:"طلبات حديثة تنتظر العربون",en:"Recent requests awaiting deposit",href:"/admin?section=bookings&task=deposit"},
 {key:"follow",ar:"متابعات عملاء مستحقة",en:"Client follow-ups due",href:"/admin?section=crm&task=follow"},
 {key:"edits",ar:"تسليمات اليوم والمتأخرة",en:"Due & overdue deliveries",href:"/admin?section=jobs&task=due"},
 {key:"unpaid",ar:"مبالغ متبقية لجلسات سابقة",en:"Balances on past sessions",href:"/admin?section=finance&task=unpaid"},
 {key:"expired",ar:"عروض انتهت صلاحيتها خلال 7 أيام",en:"Quotes expired in last 7 days",href:"/admin/quotations?filter=expired"},
 {key:"accepted",ar:"عروض مقبولة غير مرتبطة بحجز",en:"Accepted quotes not linked to bookings",href:"/admin/quotations?filter=accepted"},
 {key:"incidents",ar:"مجموعات أعطال مسجلة خلال 7 أيام",en:"Incident groups in last 7 days",href:"/admin?section=health"},
] as const;
export default function AdminTools({user,locale}:{user:SessionPayload;locale:Locale}){
 const ar=locale==="ar",t=(a:string,b:string)=>ar?a:b;
 const dialog=useRef<HTMLDialogElement>(null);
 const [mode,setMode]=useState<"search"|"notifications">("search"),[q,setQ]=useState(""),[submitted,setSubmitted]=useState(""),[results,setResults]=useState<Search|null>(null),[notice,setNotice]=useState<Notifications|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const sequence=useRef(0);
 const hasTasks=user.canBookings||user.isOwner||user.canQuotations;
 function open(next:"search"|"notifications"){sequence.current++;setMode(next);setError("");setBusy(false);if(next==="search"){setQ("");setSubmitted("");setResults(null)}dialog.current?.showModal();if(next==="notifications")void refresh()}
 function close(){sequence.current++;dialog.current?.close();setBusy(false)}
 async function refresh(){const n=++sequence.current;setBusy(true);setNotice(null);setError("");try{const d=await loadOperationsNotifications();if(n===sequence.current)setNotice(d)}catch{if(n===sequence.current)setError(t("تعذر تحميل الإشعارات. أعد المحاولة.","Could not load notifications. Retry."))}finally{if(n===sequence.current)setBusy(false)}}
 async function search(){const value=q.trim();if(value.length<2)return;const n=++sequence.current;setBusy(true);setError("");setSubmitted(value);setResults(null);try{const data=await searchAdmin(value);if(n===sequence.current)setResults(data)}catch{if(n===sequence.current)setError(t("تعذر البحث. حاول مرة أخرى.","Search unavailable. Retry."))}finally{if(n===sequence.current)setBusy(false)}}
 useEffect(()=>{const listener=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();if(!dialog.current?.open)open("search")}};window.addEventListener("keydown",listener);return()=>window.removeEventListener("keydown",listener)},[]);
 const destinations=adminNavigation(user).flatMap(g=>g.items).filter(i=>submitted&&(i.ar.includes(submitted)||i.en.toLowerCase().includes(submitted.toLowerCase())));
 const item=(href:string,title:string,detail:string,key:string)=><Link key={key} href={href} onClick={close} className="va-tool-result"><strong dir="auto">{title}</strong><small dir="auto">{detail}</small></Link>;
 return <>
  <button type="button" className="va-top-tool" onClick={()=>open("search")} title={t("بحث شامل (Ctrl+K)","Global search (Ctrl+K)")}>{t("بحث","Search")} <kbd>Ctrl K</kbd></button>
  {hasTasks&&<button type="button" className="va-top-tool" onClick={()=>open("notifications")}>{t("التنبيهات","Alerts")}</button>}
  <dialog ref={dialog} className="va-tool-dialog" onCancel={()=>{sequence.current++;setBusy(false)}} aria-label={mode==="search"?t("بحث شامل","Global search"):t("مركز التنبيهات","Notification center")} dir={ar?"rtl":"ltr"}>
   <div className="va-section-head"><h2>{mode==="search"?t("بحث في النظام","Global search"):t("مركز التنبيهات","Notification center")}</h2><button type="button" className="va-link-button" onClick={close}>{t("إغلاق","Close")}</button></div>
   {mode==="search"?<>
    <form className="va-search-form" onSubmit={e=>{e.preventDefault();void search()}}><label htmlFor="va-global-query">{t("عميل، حجز، عرض سعر أو قسم","Client, booking, quotation or section")}</label><div><input id="va-global-query" autoFocus type="search" maxLength={100} value={q} onChange={e=>setQ(e.target.value)} placeholder={t("اسم أو رقم أو مرجع العرض","Name, phone or quote reference")}/><button className="va-primary" disabled={busy||q.trim().length<2} type="submit">{t("بحث","Search")}</button></div></form>
    {destinations.length>0&&<div className="va-tool-group"><h3>{t("الأقسام","Sections")}</h3>{destinations.map(i=>item(i.href??"/admin?section="+i.id,ar?i.ar:i.en,t("فتح القسم","Open section"),i.id))}</div>}
    {results&&<>
     {results.clients.length>0&&<div className="va-tool-group"><h3>{t("العملاء","Clients")}</h3>{results.clients.map(c=>item("/admin?section=crm&clientBooking="+encodeURIComponent(c.id),c.name,c.phone,"c"+c.id))}</div>}
     {results.bookings.length>0&&<div className="va-tool-group"><h3>{t("الحجوزات","Bookings")}</h3>{results.bookings.map(b=>item("/admin?section=bookings&booking="+encodeURIComponent(b.id),b.customerName,`${b.date} · ${b.startTime} · ${b.status}`,b.id))}</div>}
     {results.quotes.length>0&&<div className="va-tool-group"><h3>{t("عروض الأسعار","Quotations")}</h3>{results.quotes.map(q=>item("/admin/quotations?focus="+encodeURIComponent(q.id),q.client,q.reference,q.id))}</div>}
     {!results.clients.length&&!results.bookings.length&&!results.quotes.length&&!destinations.length&&<p className="va-empty">{t("لا توجد نتائج مطابقة ضمن صلاحياتك.","No matching results within your permissions.")}</p>}
     <p className="va-muted">{t("يعرض البحث أول 12 حجزًا وأول 12 عرضًا مطابقًا.","Search returns up to 12 matching bookings and 12 quotations.")}</p>
    </>}
   </>:<>
    <p className="va-muted">{t("تنبيهات مباشرة مشتقة من حالة العمل الحالية. تتحدث عند الفتح أو عند الضغط على تحديث؛ بدون إرسال رسائل خارجية أو تشغيل خلفي.","Live actionable alerts derived from work records. Refreshed on open or on demand; no external messages or background polling.")}</p>
    <button className="va-link-button" disabled={busy} type="button" onClick={()=>void refresh()}>{t("تحديث","Refresh")}</button>
    {notice&&<div className="va-task-list">{tasks.filter(x=>Object.hasOwn(notice.counts,x.key)).map(x=><Link className="va-task-link" key={x.key} href={x.href} onClick={close}><span>{ar?x.ar:x.en}</span><strong data-count={notice.counts[x.key]>0}>{notice.counts[x.key]}</strong></Link>)}</div>}
    {notice&&<p className="va-muted">{t("آخر تحديث","Updated")}: {new Date(notice.at).toLocaleString(ar?"ar-EG":"en-GB",{timeZone:"Africa/Cairo"})}</p>}
   </>}
   {busy&&<p className="va-loading" role="status">{t("جاري التحميل…","Loading…")}</p>}{error&&<p className="va-error" role="alert">{error}</p>}
  </dialog>
 </>
}

