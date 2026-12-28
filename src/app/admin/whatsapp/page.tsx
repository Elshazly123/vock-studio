import AdminShell from "@/components/AdminShell";
import WhatsAppComposer from "@/components/WhatsAppComposer";
import {WhatsAppManagerControls,WhatsAppReviewButton} from "@/components/WhatsAppManagerControls";
import {WhatsAppOperations,WhatsAppReconcileButton} from "@/components/WhatsAppOperations";
import {templatePreviews,simulationCases,simulateConfirmation,ledgerFilters,bookingMessageKinds} from "@/lib/whatsapp-operations";
import {getAccountSession} from "@/lib/session";
import {getLocale} from "@/lib/locale";
import {redirect} from "next/navigation";
import Link from "next/link";
import {prisma} from "@/lib/prisma";
import {canMessage,resolveDraft} from "@/lib/whatsapp-draft";
import {whatsappConfig} from "@/lib/whatsapp-config";
import {cairoMonth,statusLabels,templates,isKind,messageBody,productionTestParams} from "@/lib/whatsapp-policy";
import {WA_CONTROL_ID,defaultWhatsAppControl,controlAllows,managerStatusLabels,queueReasonLabels,canReviewRetry,safeErrorExplanation,jobIsFresh,jobLeaseMs} from "@/lib/whatsapp-manager-policy";
export const dynamic="force-dynamic";
const filters=["reserved","accepted","sent","delivered","read","failed","rejected","unknown"];
export default async function WhatsAppPage({searchParams}:{searchParams:Promise<{kind?:string;id?:string;status?:string;booking?:string;month?:string;messageKind?:string;last4?:string;page?:string}>}){
 const user=await getAccountSession();if(!user)redirect("/admin/login");if(user.mustChangePassword)redirect("/admin/account");if(!canMessage(user))redirect("/admin");
 const {sessionVersion: _version,mustChangePassword: _password,...shellUser}=user;
 const p=await searchParams,c=whatsappConfig(),locale=await getLocale(),month=cairoMonth();
 const selected=ledgerFilters({status:p.status,kind:p.messageKind,month:p.month,booking:p.booking,last4:p.last4});
 const filter=selected.status,booking=(user.isOwner||user.canBookings)?selected.booking:undefined;
 const ledgerWhere={month:selected.month,...(filter?{status:filter}:{}),...(selected.last4?{recipient:{endsWith:selected.last4}}:{}),...(booking?{sourceId:booking,kind:{in:bookingMessageKinds}}:selected.kind?{kind:selected.kind}:{})};
 const page=typeof p.page==="string"&&/^\d{1,4}$/.test(p.page)?Math.min(1000,Math.max(1,Number(p.page))):1;
 const actorWhere=user.isOwner?{}:{actorId:user.id};
 const [draft,settings,sum,rows,counts,jobCounts,jobs,staleCount,report,totalRows]=await Promise.all([
  resolveDraft(user,p.kind,p.id),prisma.whatsAppControl.findUnique({where:{id:WA_CONTROL_ID}}),
  user.isOwner?prisma.whatsAppMessage.aggregate({where:{month},_sum:{estimatedMicros:true}}):Promise.resolve(null),
  prisma.whatsAppMessage.findMany({where:{...actorWhere,...ledgerWhere},orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*50,take:50,select:{id:true,kind:true,recipient:true,status:true,createdAt:true,updatedAt:true,estimatedMicros:true,errorCode:true,sourceId:true,metaId:true,retryOf:true}}),
  prisma.whatsAppMessage.groupBy({by:["status"],where:{...actorWhere,month,kind:{notIn:["test","production_test"]}},_count:{_all:true}}),
  prisma.whatsAppJob.groupBy({by:["state"],where:actorWhere,_count:{_all:true}}),
  prisma.whatsAppJob.findMany({where:{...actorWhere,state:{in:["queued","processing","review","skipped"]},...(booking?{bookingId:booking}:{})},orderBy:{createdAt:"desc"},take:30,select:{bookingId:true,recipient:true,state:true,reason:true,createdAt:true,updatedAt:true}}),
  prisma.whatsAppJob.count({where:{...actorWhere,state:"processing",updatedAt:{lte:new Date(Date.now()-jobLeaseMs)}}}),
  user.isOwner?prisma.whatsAppMessage.groupBy({by:["kind","status"],where:{month:selected.month},_count:{_all:true},_sum:{estimatedMicros:true}}):Promise.resolve([]),
  prisma.whatsAppMessage.count({where:{...actorWhere,...ledgerWhere}})
 ]);
 const [jobLedgers,retries]=user.isOwner?await Promise.all([
  prisma.whatsAppMessage.findMany({where:{kind:"booking_confirmed",sourceId:{in:jobs.map(j=>j.bookingId)}},distinct:["sourceId"],select:{sourceId:true}}),
  prisma.whatsAppMessage.findMany({where:{retryOf:{in:rows.map(r=>r.id)}},select:{retryOf:true}})
 ]):[[],[]];
 const ledgerBookings=new Set(jobLedgers.map(x=>x.sourceId)),retried=new Set(retries.map(x=>x.retryOf));
 const reportTotal=report.reduce((n,r)=>n+(r._sum.estimatedMicros??0),0),reportAttempts=report.reduce((n,r)=>n+r._count._all,0);
 const control=settings??defaultWhatsAppControl;
 const safeControl={paused:control.paused,automatic:control.automatic,manual:control.manual,staffManual:control.staffManual,monthlyLimitMicros:control.monthlyLimitMicros};
 const used=sum?._sum.estimatedMicros??0,limit=control.monthlyLimitMicros;
 const stateCount=(state:string)=>counts.find(r=>r.status===state)?._count._all??0;
 const jobCount=(state:string)=>jobCounts.find(r=>r.state===state)?._count._all??0;
 const pending=jobCount("queued")+jobCount("processing"),delivered=stateCount("delivered")+stateCount("read"),failed=stateCount("failed")+stateCount("rejected"),waiting=stateCount("accepted")+stateCount("sent"),uncertain=stateCount("reserved")+stateCount("unknown");
 const automatic=c.mode==="live"&&c.automatic&&controlAllows(control,true,false);
 const manual=c.mode==="live"&&controlAllows(control,false,user.isOwner);
 const canUseDraft=manual&&draft?.kind!=="quotation";
 const fmt=(n:Date)=>n.toLocaleString("ar-EG",{timeZone:"Africa/Cairo"});
 const active=c.mode==="live"&&!control.paused&&(automatic||control.manual);
 const filterHref=(s?:string,targetPage=1)=>"/admin/whatsapp?"+new URLSearchParams({month:selected.month,page:String(targetPage),...(s?{status:s}:{}),...(booking?{booking}:{}),...(selected.kind?{messageKind:selected.kind}:{}),...(selected.last4?{last4:selected.last4}:{})});
 return <AdminShell user={shellUser} locale={locale} active="whatsapp">
 <div className="va-pageintro mb-6"><div><h1>مركز رسائل WhatsApp</h1><p>متابعة التأكيدات والتسليم والتحكم في الإرسال والميزانية.</p></div><span className="va-status" data-status={active?"confirmed":"pending"}>{active?"الربط مفعّل":c.mode==="production_test"?"اختبار المالك فقط":"الإرسال متوقف"}</span></div>
 {user.isOwner&&<WhatsAppManagerControls key={settings?.updatedAt.toISOString()??"default"} control={safeControl} live={c.mode==="live"} autoAvailable={c.mode==="live"&&c.automatic} pending={pending}/>}
 {user.isOwner&&<WhatsAppOperations previews={templatePreviews()} simulations={simulationCases.map(([key,label])=>({label,result:simulateConfirmation(key)!}))}/>}
 <section className="va-panel mb-5"><div className="va-section-head"><h2>تنبيهات التشغيل</h2><span className="va-muted">من السجل والإعدادات الحالية</span></div>
 <div className="grid gap-2 sm:grid-cols-2 text-sm">
 <p>استقبال التحديثات الموقعة: <strong className={c.webhookEnabled?"text-green-300":"text-amber-300"}>{c.webhookEnabled?"مهيأ في الإعدادات":"غير مهيأ"}</strong> <span className="va-muted">· لا يثبت اتصال Meta وحده</span></p>
 <p className={staleCount?"text-amber-300":""}>طلبات معالجة تجاوزت المهلة: {staleCount}</p>
 <p className={failed?"text-amber-300":""}>فشل أو رفض هذا الشهر: {failed}</p><p className={uncertain?"text-amber-300":""}>نتائج غير محسومة هذا الشهر: {uncertain}</p>
 </div>{(staleCount>0||failed>0||uncertain>0)&&<p role="alert" className="text-amber-300 text-sm mt-3">تحتاج مراجعة السجل. لا تعِد إرسال نتيجة غير محسومة.</p>}
 </section>
 <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
 {([{label:"تم التسليم أو القراءة",value:delivered,color:"text-green-300"},{label:"فشل أو رفض",value:failed,color:"text-red-300"},{label:"استلمتها Meta",value:waiting,color:"text-amber-300"},{label:"طلبات في الطابور",value:pending,color:"text-amber-300"}]).map(x=><div key={x.label} className="va-panel"><p className="va-muted">{x.label}</p><strong className={"text-2xl "+x.color}>{x.value}</strong></div>)}
 </section>
 <section className="va-panel mb-5"><div className="va-section-head"><h2>تأكيد الحجز التلقائي</h2><span className="va-muted">{automatic?"مفعّل":"متوقف"}</span></div><p>تأكيد الحجز فقط، بعد موافقة مرتبطة بالرقم. الطلبات غير المؤكدة أو الفاشلة لا تعاد تلقائيًا. لا يوجد إرسال تلقائي للتذكير أو الإلغاء أو التسويق.</p><p className="va-muted mt-2">هذا الشهر: {uncertain} محاولة نتيجتها غير مؤكدة (بدون الاختبارات). إجمالي الطلبات التي تحتاج مراجعة: {jobCount("review")}.</p></section>
 {user.isOwner&&<section className="va-panel mb-5"><div className="va-section-head"><h2>ميزانية الشهر</h2><strong dir="ltr">USD {(used/1e6).toFixed(4)} / {(limit/1e6).toFixed(2)}</strong></div><progress className="w-full accent-amber-500" value={Math.min(used,limit||1)} max={limit||1}/><p className="va-muted">المتبقي التقديري: {(Math.max(0,limit-used)/1e6).toFixed(4)} USD · {Math.floor(Math.max(0,limit-used)/c.rate)} محاولة حسب سعر الحجز الحالي. كل محاولة محجوزة محسوبة، بما فيها الاختبارات؛ ليس هذا مبلغ فاتورة Meta الفعلي.</p>{used>=limit?<p className="text-red-300 mt-2">السقف التقديري مستنفد. لا يمكن حجز محاولات جديدة.</p>:used>=limit*.8?<p className="text-amber-300 mt-2">تنبيه: استُهلك 80% على الأقل من السقف.</p>:null}</section>}
 {!draft&&c.mode!=="production_test"&&<section className="va-panel mb-5"><div className="va-section-head"><h2>إنشاء رسالة من سجل العميل</h2></div><div className="va-action-row">{(user.isOwner||user.canBookings)&&<><Link className="va-link-button" href="/admin?section=bookings">الحجوزات</Link><Link className="va-link-button" href="/admin?section=jobs">المونتاج</Link><Link className="va-link-button" href="/admin?section=hours">رصيد الساعات</Link></>}{(user.isOwner||user.canQuotations)&&<Link className="va-link-button" href="/admin/quotations">عروض الأسعار</Link>}</div></section>}
 {p.kind&&!draft&&<p className="va-error" role="alert">هذا السجل غير متاح أو ليس لديك الصلاحية.</p>}
 {draft?.kind==="quotation"&&<p className="va-muted mb-3">الإرسال المباشر لرابط عرض السعر متوقف حتى ربط رقم مستلم موثّق بالعرض. استخدم طريقة المشاركة الحالية بعد التأكد من العميل.</p>}
 {c.productionDiagnosticRetry&&user.isOwner&&<p className="va-muted mb-3">محاولة تشخيصية واحدة فقط. لا تعِد الإرسال.</p>}
 <WhatsAppComposer key={(draft?.id??"none")+"-"+(draft?.kind??"none")} draft={draft} mode={c.mode==="live"&&!canUseDraft?"off":c.mode} testRecipient={(c.mode==="test"||c.mode==="production_test")&&user.isOwner?c.testRecipient:null} testBody={c.mode==="production_test"&&user.isOwner?messageBody("booking_confirmed",productionTestParams):c.mode==="test"&&user.isOwner?"Meta Hello World — لا تحتوي على أي بيانات عميل.":""} owner={user.isOwner}/>
 <section className="va-panel mb-5"><div className="va-section-head"><h2>طابور التأكيدات</h2><span className="va-muted">آخر {jobs.length} طلب غير مكتمل أو متجاوز</span></div>
 {!jobs.length?<p className="va-empty">لا توجد طلبات تحتاج مراجعة.</p>:<div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th>الحجز</th><th>المستلم</th><th>الحالة</th><th>السبب</th><th>الوقت</th>{user.isOwner&&<th>الإجراء</th>}</tr></thead><tbody>{jobs.map(j=><tr key={j.bookingId} className="border-t border-neutral-800"><td className="p-2"><Link className="text-amber-300" href={"/admin?section=bookings&booking="+encodeURIComponent(j.bookingId)}>فتح الحجز</Link></td><td dir="ltr">{j.recipient?"••••"+j.recipient.slice(-4):"—"}</td><td>{managerStatusLabels[j.state]??j.state}</td><td>{j.reason?queueReasonLabels[j.reason]??"راجع السجل":"—"}</td><td>{fmt(j.createdAt)}</td>{user.isOwner&&<td>{j.state==="processing"&&Date.now()-j.updatedAt.getTime()>=jobLeaseMs?<WhatsAppReconcileButton id={j.bookingId}/>:automatic&&j.state==="review"&&jobIsFresh(j.createdAt)&&!ledgerBookings.has(j.bookingId)?<WhatsAppReviewButton id={j.bookingId} kind="recover"/>:"—"}</td>}</tr>)}</tbody></table></div>}
 </section>
 {user.isOwner&&<section className="va-panel mb-5"><div className="va-section-head"><h2>تقرير التكلفة · {selected.month}</h2><a className="va-link-button" href={"/admin/whatsapp/export?month="+selected.month}>CSV</a></div>
 <p className="text-sm">{reportAttempts} محاولة · <strong dir="ltr">USD {(reportTotal/1e6).toFixed(4)}</strong> تقديري (يتضمن الاختبارات والمحاولات المحجوزة، وليس الفاتورة الفعلية).</p>
 <div className="mt-3 overflow-x-auto"><table className="w-full text-sm"><thead><tr><th>النوع</th><th>الحالة</th><th>المحاولات</th><th>USD تقديري</th></tr></thead><tbody>{report.map(r=><tr key={r.kind+":"+r.status} className="border-t border-neutral-800"><td className="p-2">{isKind(r.kind)?templates[r.kind].label:"اختبار"}</td><td>{statusLabels[r.status]??"تحتاج مراجعة"}</td><td>{r._count._all}</td><td dir="ltr">{((r._sum.estimatedMicros??0)/1e6).toFixed(4)}</td></tr>)}</tbody></table>{!report.length&&<p className="va-muted mt-2">لا توجد محاولات مسجلة للشهر المختار.</p>}</div></section>}
 <section className="va-panel"><div className="va-section-head"><h2>سجل الإرسال</h2><span className="va-muted">{totalRows} نتيجة · عرض {rows.length}</span></div>
 {booking&&<p className="va-muted mb-2">عرض سجل حجز محدد · <Link href="/admin/whatsapp" className="text-amber-300">كل الرسائل</Link></p>}
 <form action="/admin/whatsapp" method="get" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4 mb-3">
 <label className="text-sm">الشهر<input name="month" type="month" max={month} defaultValue={selected.month} className="w-full mt-1 rounded border border-neutral-700 bg-neutral-900 p-2"/></label>
 <label className="text-sm">نوع الرسالة<select name="messageKind" defaultValue={booking?"":selected.kind??""} disabled={!!booking} className="w-full mt-1 rounded border border-neutral-700 bg-neutral-900 p-2"><option value="">الكل</option>{Object.entries(templates).map(([kind,t])=><option value={kind} key={kind}>{t.label}</option>)}<option value="test">اختبار</option><option value="production_test">اختبار المالك</option></select></label>
 {(user.isOwner||user.canBookings)&&<label className="text-sm">رقم الحجز<input name="booking" maxLength={80} defaultValue={booking??""} className="w-full mt-1 rounded border border-neutral-700 bg-neutral-900 p-2"/></label>}
 <label className="text-sm">آخر 4 أرقام من الموبايل<input name="last4" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} defaultValue={selected.last4??""} className="w-full mt-1 rounded border border-neutral-700 bg-neutral-900 p-2" dir="ltr"/></label>
 {filter&&<input type="hidden" name="status" value={filter}/>}<button className="va-primary">بحث / فلترة</button></form>
 <div className="va-action-row mb-3 flex-wrap"><Link className={"va-link-button "+(!filter?"text-amber-300":"")} href={filterHref()}>الكل</Link>{filters.map(s=><Link className={"va-link-button "+(filter===s?"text-amber-300":"")} key={s} href={filterHref(s)}>{statusLabels[s]}</Link>)}</div>
 {!rows.length?<p className="va-empty">لا توجد محاولات إرسال بهذا الفلتر.</p>:<div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th>الرسالة</th><th>المستلم</th><th>الحالة</th><th>آخر تحديث</th><th>التقدير</th>{user.isOwner&&<th>الإجراء</th>}</tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-t border-neutral-800"><td className="p-2">{isKind(r.kind)?templates[r.kind].label:"اختبار"}{r.retryOf&&<p className="va-muted text-xs">محاولة مراجعة</p>}{r.kind==="booking_confirmed"&&<Link className="text-amber-300 text-xs block" href={"/admin?section=bookings&booking="+encodeURIComponent(r.sourceId)}>فتح الحجز</Link>}</td><td dir="ltr">••••{r.recipient.slice(-4)}</td><td>{statusLabels[r.status]??r.status}{r.errorCode?" ("+r.errorCode+")":null}{["failed","rejected"].includes(r.status)&&<p className="va-muted max-w-xs text-xs">{safeErrorExplanation(r.errorCode)}</p>}{r.status==="unknown"&&<p className="va-muted text-xs">لا تعد الإرسال حتى تتأكد من النتيجة.</p>}</td><td>{fmt(r.updatedAt)}</td><td dir="ltr">{(r.estimatedMicros/1e6).toFixed(4)} USD</td>{user.isOwner&&<td>{manual&&r.kind==="booking_confirmed"&&canReviewRetry(r)&&!retried.has(r.id)?<WhatsAppReviewButton id={r.id} kind="retry"/>:"—"}</td>}</tr>)}</tbody></table></div>}
 <div className="va-action-row mt-4 justify-between">
 {page>1?<Link className="va-link-button" href={filterHref(filter,page-1)}>السابق</Link>:<span/>}
 <span className="va-muted">صفحة {page} / {Math.max(1,Math.ceil(totalRows/50))}</span>
 {page*50<totalRows&&page<1000?<Link className="va-link-button" href={filterHref(filter,page+1)}>التالي</Link>:<span/>}</div>
 </section></AdminShell>
}
