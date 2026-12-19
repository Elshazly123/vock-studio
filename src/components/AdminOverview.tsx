"use client";
import Link from "next/link";
import {useState,useEffect} from "react";
import type {Locale} from "@/lib/i18n";
import type {SessionPayload} from "@/lib/auth";
import type {AdminSection} from "@/lib/admin-navigation";
import {loadAdminOverview} from "@/lib/admin-overview";
import {formatEGP} from "@/lib/types";
import {OutstandingPanel} from "./AdminExecutive";
import {adminNavigation} from "@/lib/admin-navigation";
import {clock} from "@/lib/package-choice";
type Data=Awaited<ReturnType<typeof loadAdminOverview>>;
type Navigate=(s:AdminSection,options?:{manual?:boolean;status?:string;search?:string;task?:string})=>void;
export default function AdminOverview({user,locale,onNavigate,finance=false,outstanding=false}:{user:SessionPayload;locale:Locale;onNavigate:Navigate;finance?:boolean;outstanding?:boolean}){
 const ar=locale==="ar",t=(a:string,b:string)=>ar?a:b;
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(false),[refresh,reload]=useState(0),[search,setSearch]=useState("");
 useEffect(()=>{if(!user.canBookings)return;let live=true;setData(null);setError(false);loadAdminOverview().then(r=>{if(live)setData(r)}).catch(()=>{if(live)setError(true)});return()=>{live=false}},[user.canBookings,refresh]);
 const number=(n:number)=>n.toLocaleString(ar?"ar-EG":"en-GB");
 const date=data?new Date(data.day+"T12:00:00Z").toLocaleDateString(ar?"ar-EG":"en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}):"";
 const price=(n:number)=>formatEGP(n,locale);
 const period=data?new Date(data.monthLabel+"-01T12:00:00Z").toLocaleDateString(ar?"ar-EG":"en-GB",{month:"long",year:"numeric",timeZone:"UTC"}):"";
 return <section className="va-overview">
  <div className="va-pageintro"><div><p className="va-muted">{date||t("إدارة الاستوديو","Studio management")}</p><h1>{finance?t("الحجوزات والتحصيل","Bookings & collections"):t("أهلاً، "+user.name,"Welcome, "+user.name)}</h1><p>{finance?t("ملخص مالي للحجوزات المؤكدة حسب تاريخ الجلسة","Financial summary of confirmed bookings by session date"):t("نظم يومك وتابع الحجوزات والعملاء والتسليمات.","Manage your day, bookings, clients and deliveries.")}</p></div>
   <div className="va-action-row">{user.isOwner&&user.canBookings&&!finance&&<button className="va-link-button" onClick={()=>onNavigate("reports")}>{t("التقارير التنفيذية","Executive dashboard")}</button>}{user.canBookings&&<button className="va-primary" type="button" onClick={()=>onNavigate("bookings",{manual:true})}>+ {t("حجز جديد","New booking")}</button>}{(user.isOwner||user.canQuotations)&&<Link href="/admin/quotations?new=1" className="va-link-button">+ {t("عرض سعر","Quotation")}</Link>}</div>
  </div>
  {!finance&&<div className="va-panel va-workspace-shortcuts"><div className="va-section-head"><h2>{user.isOwner?t("مساحة المدير","Owner workspace"):t("أقسام عملك","Your workspace")}</h2><span className="va-muted">{t("حسب الصلاحيات المخصصة","Based on assigned permissions")}</span></div><div className="va-quick-grid">{adminNavigation(user).flatMap(g=>g.items).filter(i=>["bookings","agenda","crm","jobs","quotations","reports","activity","sets","portfolio","pricing","team","settings","health"].includes(i.id)).map(i=>i.href?<Link key={i.id} className="va-link-button" href={i.href}>{ar?i.ar:i.en}</Link>:<button key={i.id} type="button" className="va-link-button" onClick={()=>onNavigate(i.id)}>{ar?i.ar:i.en}</button>)}</div></div>}
  {user.canBookings&&<>
   <div className="va-section-head"><h2>{finance?t("ملخص الشهر الحالي","Current month summary"):t("مؤشرات العمل","Operational metrics")}</h2><button type="button" className="va-link-button" onClick={()=>reload(i=>i+1)}>{t("تحديث","Refresh")}</button></div>
   {error?<div role="alert" className="va-error">{t("تعذر تحميل الملخص. يمكنك فتح أقسام العمل من القائمة أو المحاولة مجددًا.","Summary unavailable. Open your work sections or retry.")} <button onClick={()=>reload(i=>i+1)} className="va-link-button">{t("إعادة المحاولة","Retry")}</button></div>:!data?<div className="va-loading" role="status">{t("جاري تحميل بيانات الاستوديو…","Loading studio data…")}</div>:<>
    <div className="va-metrics">
     {(finance?[
       {label:t("قيمة الحجوزات المؤكدة","Confirmed booking value"),value:price(data.booked),detail:period},
       {label:t("صافي الدفعات المسجلة","Recorded net payments"),value:price(data.recorded),detail:t("دفعات ناقص مستردات","Payments less refunds")},
       {label:t("عدد الجلسات المؤكدة","Confirmed sessions"),value:number(data.monthCount),detail:period},
       {label:t("ساعات التصوير المحجوزة","Booked shooting hours"),value:number(data.hours),detail:period},
      ]:[
       {label:t("حجوزات اليوم المؤكدة","Today's confirmed bookings"),value:number(data.todayCount),detail:t("حسب تاريخ الجلسة","By session date")},
       {label:t("تحويلات بحاجة للمراجعة","Transfers awaiting review"),value:number(data.pendingReview),detail:t("كل الطلبات المفتوحة","All open requests")},
       user.isOwner?{label:t("قيمة حجوزات الشهر","Monthly confirmed booking value"),value:price(data.booked),detail:period}:{label:t("متابعات عملاء مستحقة","Due client follow-ups"),value:number(data.followups),detail:t("اليوم والمتأخرة","Today & overdue")},
       {label:t("تسليمات مستحقة","Deliveries due"),value:number(data.edits),detail:t("اليوم والمتأخرة","Today & overdue")},
      ]).map((m,i)=><article key={m.label} className={"va-metric va-metric-"+i}><p>{m.label}</p><strong>{m.value}</strong><small>{m.detail}</small></article>)}
    </div>
    {finance?<div className="va-panel"><h2>{t("التوزيع اليومي للحجوزات","Confirmed sessions by day")}</h2><p className="va-muted">{t("قيمة الحجوزات ليست الإيرادات المحصلة. صافي الدفعات يخص الحجوزات المؤكدة في هذا الشهر فقط ولا يشمل مبيعات أرصدة الساعات أو الدفعات غير المسجلة.","Booking value is not collected revenue. Net payments refer to confirmed sessions this month only and exclude wallet sales and unrecorded payments.")}</p>
      {!data.monthDays.length?<p className="va-empty">{t("مفيش حجوزات مؤكدة خلال الشهر.","No confirmed sessions this month.")}</p>:<div className="va-bar-list">{data.monthDays.map(d=><div className="va-bar-row" key={d.day}><span>{d.day.slice(5)}</span><div><i style={{width:(100*d.count/Math.max(...data.monthDays.map(x=>x.count)))+"%"}}/></div><strong>{number(d.count)}</strong></div>)}</div>}
      <button type="button" className="va-link-button" onClick={()=>onNavigate("agenda")}>{t("عرض تفاصيل التقويم والتحصيل","Open calendar & payment details")}</button>
    </div>:<div className="va-overview-grid">
      <article className="va-panel"><div className="va-section-head"><h2>{t("جدول اليوم","Today's schedule")}</h2><button type="button" className="va-text-button" onClick={()=>onNavigate("agenda")}>{t("عرض التقويم","View calendar")}</button></div>
       {!data.todayRows.length?<div className="va-empty">{t("لا توجد طلبات أو حجوزات اليوم.","No booking requests or sessions today.")}</div>:<div className="va-agenda-list">{data.todayRows.map(r=><div key={r.id} className="va-agenda-row"><div className="va-time" dir="ltr">{clock(r.startTime,ar)}<small>{r.tierHours} {t("س","h")}</small></div><div><strong dir="auto">{r.customerName}</strong><small>{r.set.name} · {r.category.label}</small></div><span className="va-status" data-status={r.status}>{r.status==="confirmed"?t("مؤكد","Confirmed"):r.status==="pending_verification"?t("مراجعة","Review"):t("انتظار العربون","Awaiting deposit")}</span></div>)}</div>}
       {data.todayRows.length===30&&<p className="va-muted">{t("يعرض أول 30 طلبًا. افتح التقويم لعرض باقي اليوم.","First 30 requests. Open calendar for more.")}</p>}
      </article>
      <article className="va-panel"><h2>{t("تحتاج إلى إجراء","Needs attention")}</h2><div className="va-task-list">
       {[
        {label:t("مراجعة تحويلات العربون","Review deposits"),count:data.pendingReview,target:"bookings" as const,status:"pending_verification"},
        {label:t("طلبات انتظار العربون","Awaiting deposits"),count:data.pendingDeposit,target:"bookings" as const,status:"pending_deposit"},
        {label:t("متابعة العملاء","Client follow-ups"),count:data.followups,target:"crm" as const,task:"follow"},
        {label:t("تسليمات اليوم والمتأخرة","Due & overdue deliveries"),count:data.edits,target:"jobs" as const,task:"due"},
       ].map(task=><button type="button" key={task.label} onClick={()=>onNavigate(task.target,{status:task.status,task:task.task})}><span>{task.label}</span><strong data-count={task.count>0}>{number(task.count)}</strong></button>)}
      </div><form className="va-search-form" onSubmit={e=>{e.preventDefault();if(search.trim())onNavigate("crm",{search:search.trim()})}}><label htmlFor="va-customer-search">{t("بحث سريع عن عميل","Quick client search")}</label><div><input id="va-customer-search" maxLength={100} value={search} onChange={e=>setSearch(e.target.value)} placeholder={t("الاسم أو رقم الموبايل","Name or phone")}/><button className="va-link-button" type="submit">{t("بحث","Search")}</button></div></form>
      <button type="button" className="va-text-button" onClick={()=>onNavigate("finance")}>{t("عرض الملخص المالي","View financial summary")}</button></article>
     </div>}
   </>}
  </>}
  {finance&&user.canBookings&&<OutstandingPanel locale={locale} initialOpen={outstanding}/>}
 </section>
}
