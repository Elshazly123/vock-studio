import AdminShell from "@/components/AdminShell";
import AiManagerAdvisor from "@/components/AiManagerAdvisor";
import Link from "next/link";
import {redirect} from "next/navigation";
import {getAccountSession} from "@/lib/session";
import {getLocale} from "@/lib/locale";
import {canUseAiManager,canAnalyzeTopic,managerModelReady,managerInsights,type ManagerSnapshot,type ManagerTopic} from "@/lib/ai-manager-policy";
import {readManagerSnapshot} from "@/lib/ai-manager-data";

export const dynamic="force-dynamic";
const options:{id:ManagerTopic;ar:string;en:string}[]=[
 {id:"brief",ar:"ملخص الإدارة وأولويات اليوم",en:"Executive brief and priorities"},
 {id:"bookings",ar:"الحجوزات والطلب",en:"Bookings and demand"},
 {id:"clients",ar:"متابعة العملاء وإعادة الحجز",en:"Client follow-up and repeat bookings"},
 {id:"quotes",ar:"عروض الأسعار",en:"Quotation pipeline"},
 {id:"system",ar:"تشغيل النظام والواتساب",en:"System operations and WhatsApp"}];
export default async function ManagerPage(){
 const session=await getAccountSession();if(!session)redirect("/admin/login");if(session.mustChangePassword)redirect("/admin/account");if(!canUseAiManager(session))redirect("/admin");
 const {sessionVersion,mustChangePassword,...user}=session,locale=await getLocale(),ar=locale==="ar",t=(a:string,b:string)=>ar?a:b;
 let snapshot:ManagerSnapshot|null=null;
 try{snapshot=await readManagerSnapshot(user)}catch{/* Do not substitute healthy/zero metrics when unavailable. */}
 const fmt=(n:number)=>new Intl.NumberFormat(ar?"ar-EG":"en-GB",{maximumFractionDigits:2}).format(n);
 const money=(cents:number)=>fmt(cents/100)+" "+t("ج.م","EGP");
 const card=(label:string,value:string,detail:string,href?:string)=><div className="va-panel min-w-0" key={label}><p className="va-muted text-sm">{label}</p><strong className="mt-1 block break-words text-2xl tracking-tight">{value}</strong><p className="va-muted mt-1 text-xs">{detail}</p>{href&&<Link className="mt-3 inline-block text-xs text-amber-300" href={href}>{t("فتح المصدر","Open source")}</Link>}</div>;
 return <AdminShell user={user} locale={locale} active="ai-manager">
  <div className="va-pageintro mb-5"><div><h1>VOCK AI Manager</h1><p>{t("مركز القرار · مؤشرات فعلية وتوصيات للمديرين","Management intelligence · verified metrics and recommendations")}</p></div><span className="va-status" data-status="confirmed">{t("قراءة فقط","Read only")}</span></div>
  {!snapshot?<section className="va-panel" role="alert"><h2>{t("البيانات غير متاحة الآن","Data unavailable")}</h2><p className="va-muted mt-2">{t("لم نتمكن من قراءة المؤشرات. لا تعتبر ذلك دليلًا على سلامة النظام.","Metrics could not be loaded. This is not evidence of system health.")}</p><Link href="/admin/ai-manager" className="va-link-button mt-3 inline-block">{t("حاول مجددًا","Try again")}</Link></section>:<>
  <section className="va-panel mb-4">
   <div className="va-section-head"><h2>{t("أولويات الإدارة","Management priorities")}</h2><Link href="/admin/ai-manager" className="va-link-button">{t("تحديث المؤشرات","Refresh metrics")}</Link></div>
   <p className="va-muted text-xs mb-3">{t("تم الحساب","Calculated")} · {new Intl.DateTimeFormat(ar?"ar-EG":"en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Cairo"}).format(new Date(snapshot.asOf))} · {t("بتوقيت القاهرة","Cairo time")}</p>
   {managerInsights(snapshot).length===0?<p className="va-muted">{t("لا توجد تنبيهات مطابقة لقواعد المراجعة الآن. لا يعني ذلك عدم وجود مشكلات أخرى.","No alerts matched the current review rules. Other issues may still exist.")}</p>:<div className="space-y-2">
    {managerInsights(snapshot).map((i,index)=><article className="rounded-lg border border-neutral-800 p-3 flex gap-3 items-start" key={i.href+index}><span className={"rounded-full w-2 h-2 shrink-0 mt-2 "+(i.level==="urgent"?"bg-red-400":i.level==="review"?"bg-amber-400":"bg-neutral-400")} aria-label={i.level}/><div className="flex-1 min-w-0"><div className="flex flex-wrap gap-2 items-baseline"><h3 className="font-semibold text-sm">{i.title[ar?0:1]}</h3><span className="text-xs va-muted">{i.level==="urgent"?t("أولوية عالية","High priority"):i.level==="review"?t("مراجعة","Review"):t("فرصة","Opportunity")}</span></div><p className="va-muted text-sm mt-1">{i.detail[ar?0:1]}</p></div><Link className="text-xs text-amber-300 shrink-0" href={i.href}>{t("مراجعة","Review")}</Link></article>)}
   </div>}
  </section>
  <div className="grid gap-3 grid-cols-2 xl:grid-cols-4 mb-5">
    {card(t("حجوزات مؤكدة اليوم","Confirmed today"),fmt(snapshot.operations.todayConfirmed),snapshot.day,"/admin?section=agenda")}
    {card(t("حجوزات الأيام الـ7 القادمة","Next 7 calendar days"),fmt(snapshot.operations.nextSevenConfirmed),fmt(snapshot.operations.nextSevenHours)+" "+t("ساعة محجوزة تشمل اليوم","booked hours including today"),"/admin?section=agenda")}
    {card(t("حجوزات الشهر المؤكدة","Confirmed this month"),fmt(snapshot.operations.monthConfirmed),fmt(snapshot.operations.monthHours)+" "+t("ساعة جلسات","session hours"),"/admin?section=bookings")}
    {card(t("فرص إعادة الحجز","Repeat-booking candidates"),fmt(snapshot.operations.rebookCandidates),t("عملاء سابقون بلا حجز مؤكد اليوم أو بعده","Past clients without a confirmed booking today or later"),"/admin?section=crm")}
  </div>
  <section className="va-panel mb-5">
   <div className="va-section-head"><h2>{t("اتجاه الطلب","Demand trend")}</h2><span className="va-muted">{t("آخر 30 يومًا مقابل الـ30 السابقة","Last 30 days vs previous 30")}</span></div>
   <p className="va-muted text-xs mb-3">{t("طلبات غير ملغاة أو مؤرشفة حسب وقت الإنشاء، وليست عدد الحجوزات المؤكدة.","Non-cancelled, non-archived requests by creation time; not confirmed bookings.")}</p>
   {[[t("الفترة الحالية","Current period"),snapshot.operations.recentRequests],[t("الفترة السابقة","Previous period"),snapshot.operations.previousRequests]].map(([label,n])=><div className="mb-3" key={label}><div className="flex justify-between text-sm"><span>{label}</span><strong>{fmt(Number(n))}</strong></div><div className="h-2 mt-1 rounded bg-neutral-800"><div className="h-2 rounded bg-amber-500" style={{width:(Number(n)/Math.max(1,snapshot!.operations.recentRequests,snapshot!.operations.previousRequests)*100)+"%"}}/></div></div>)}
   <p className="va-muted text-xs">{t("الساعات المحجوزة ليست نسبة إشغال، ولا تكفي لتوقع الإيراد أو الربح.","Booked hours are not an occupancy rate or sufficient to forecast revenue or profit.")}</p>
  </section>
  {snapshot.quotations&&<section className="mb-5"><h2 className="text-lg font-semibold mb-3">{t("مسار عروض الأسعار","Quotation pipeline")}</h2><div className="grid gap-3 sm:grid-cols-3">
   {card(t("عروض مفتوحة","Open quotes"),fmt(snapshot.quotations.open),t("مرسلة أو مشاهدة ولم تنتهِ","Sent or viewed, not expired"),"/admin/quotations")}
   {card(t("تنتهي خلال أسبوع","Expiring in 7 days"),fmt(snapshot.quotations.expiring),t("من العروض المفتوحة","From open quotes"),"/admin/quotations")}
   {card(t("مقبولة هذا الشهر","Accepted this month"),fmt(snapshot.quotations.acceptedMonth),t("تاريخ القبول المسجل","Recorded acceptance date"),"/admin/quotations")}
  </div></section>}
  {snapshot.owner&&<>
   <section className="mb-5"><h2 className="text-lg font-semibold mb-3">{t("المالية · المالك فقط","Finance · owner only")}</h2><div className="grid gap-3 sm:grid-cols-3">
    {card(t("قيمة الجلسات النقدية المؤكدة","Confirmed cash-session value"),money(snapshot.owner.finance.monthCashBookingCents),t("جلسات شهر الحجز دون باقات الساعات","Sessions scheduled this month, excluding wallet redemptions"),"/admin?section=finance")}
    {card(t("صافي المدفوع المسجل","Recorded net payments"),money(snapshot.owner.finance.recordedNetCents),t("مدفوعات تلك الجلسات ناقص المرتجعات","Recorded payments minus refunds for these sessions"),"/admin?section=finance")}
    {card(t("المتبقي المسجل","Recorded outstanding"),money(snapshot.owner.finance.outstandingCents),t("المستحق غير المحصّل لتلك الجلسات","Uncollected balance for these sessions"),"/admin?section=finance")}
   </div><p className="va-muted text-xs mt-2">{t("ليست أرباحًا أو تدفقًا نقديًا للشهر؛ لا تشمل جميع مصادر الدخل والمصروفات.","Not profit or monthly cash flow; excludes other income and expenses.")}</p></section>
   <section className="mb-5"><h2 className="text-lg font-semibold mb-3">{t("صحة النظام والتحويلات · المالك فقط","System and conversion · owner only")}</h2><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    {card(t("وقائع النظام المسجلة","Recorded incident hits"),fmt(snapshot.owner.system.incidentHits),fmt(snapshot.owner.system.criticalHits)+" "+t("حرجة · نحو 24 ساعة","critical · approx. 24h"),"/admin?section=health")}
    {card(t("التأكيد التلقائي","Automatic confirmation"),snapshot.owner.system.confirmedAutomatic?t("مفعّل","Enabled"):t("متوقف","Off"),t("حالة الإعدادات، لا إثبات التسليم","Configured state, not a delivery guarantee"),"/admin/whatsapp")}
    {card(t("تكلفة واتساب المقدّرة","Estimated WhatsApp usage"),"$"+(snapshot.owner.system.estimatedMicros/1000000).toFixed(4),t("هذا الشهر، تشمل الاختبارات","This month, including tests"),"/admin/whatsapp")}
    {card(t("زيارات مرتبطة بحجز مؤكد","Visits linked to confirmed bookings"),snapshot.owner.conversion.visits?fmt(snapshot.owner.conversion.confirmedVisits/snapshot.owner.conversion.visits*100)+"%":"—",fmt(snapshot.owner.conversion.confirmedVisits)+"/"+fmt(snapshot.owner.conversion.visits)+" "+t("زيارة متتبعة هذا الشهر","tracked visits this month"),"/admin?section=conversions")}
   </div></section>
  </>}
  <AiManagerAdvisor locale={locale} enabled={managerModelReady()} topics={options.filter(x=>canAnalyzeTopic(user,x.id))}/>
  <p className="va-muted text-xs">{t("الصلاحية: مالك الحساب أو مدير لديه إدارة الفريق والحجوزات. بيانات المالية والنظام والتحويلات الخاصة بالمالك محجوبة عن جميع أعضاء الفريق.","Access: owner or managers with team and booking permissions. Owner finance, system and conversion aggregates are not exposed to team members.")}</p>
  </>}
 </AdminShell>
}
