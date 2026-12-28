import AdminShell from "@/components/AdminShell";
import WhatsAppComposer from "@/components/WhatsAppComposer";
import {getAccountSession} from "@/lib/session";
import {getLocale} from "@/lib/locale";
import {redirect} from "next/navigation";
import Link from "next/link";
import {prisma} from "@/lib/prisma";
import {canMessage,resolveDraft} from "@/lib/whatsapp-draft";
import {whatsappConfig} from "@/lib/whatsapp-config";
import {cairoMonth,monthlyCap,statusLabels,templates,isKind,messageBody,productionTestParams} from "@/lib/whatsapp-policy";
export const dynamic="force-dynamic";
export default async function WhatsAppPage({searchParams}:{searchParams:Promise<{kind?:string;id?:string}>}){
 const user=await getAccountSession();if(!user)redirect("/admin/login");if(user.mustChangePassword)redirect("/admin/account");if(!canMessage(user))redirect("/admin");
 const {sessionVersion: _version,mustChangePassword: _password,...shellUser}=user;
 const p=await searchParams,c=whatsappConfig(),locale=await getLocale();
 const [draft,sum,rows]=await Promise.all([resolveDraft(user,p.kind,p.id),prisma.whatsAppMessage.aggregate({where:{month:cairoMonth()},_sum:{estimatedMicros:true}}),prisma.whatsAppMessage.findMany({where:user.isOwner?{}:{actorId:user.id},orderBy:{createdAt:"desc"},take:50,select:{id:true,kind:true,recipient:true,status:true,createdAt:true,estimatedMicros:true,errorCode:true}})]);
 const used=sum._sum.estimatedMicros??0;
 return <AdminShell user={shellUser} locale={locale} active="whatsapp">
 <div className="va-pageintro mb-6"><div><h1>مركز رسائل WhatsApp</h1><p>التلقائي: تأكيد الحجز فقط (ملخص تفاصيل الحجز والمبالغ). كل الرسائل الأخرى يدوية.</p></div><span className="va-status" data-status={c.mode==="live"?"confirmed":"pending"}>{c.mode==="off"?"الإرسال متوقف":c.mode==="test"?"وضع الاختبار":c.mode==="production_test"?"اختبار فعلي للمالك فقط":"الربط مفعّل"}</span></div>
 <section className="va-panel mb-5"><div className="va-section-head"><h2>التأكيد التلقائي للحجوزات</h2><span className="va-muted">{c.mode==="live"&&c.automatic?"مفعّل":"بانتظار تفعيل الربط الرسمي"}</span></div><p>يتم إرسال ملخص الحجز مرة واحدة عند تأكيده، بعد موافقة العميل، ويحسب المتبقي من المدفوعات المسجلة. لا يُرسل عند التذكير أو التعديل أو الإلغاء تلقائيًا.</p></section>
 <section className="va-panel mb-5"><div className="va-section-head"><h2>ميزانية الشهر</h2><strong dir="ltr">USD {(used/1e6).toFixed(4)} / 2.00</strong></div><progress className="w-full accent-amber-500" value={Math.min(used,monthlyCap)} max={monthlyCap}/><p className="va-muted">متاح تقديرياً: {((monthlyCap-used)/1e6).toFixed(4)} USD. الحد يخص محاولات الإرسال من هذا الموقع، وليس فواتير Meta أو الرسائل من جهات أخرى. يتم حجز التكلفة حتى للمحاولات غير المؤكدة.</p></section>
 {p.kind&&!draft&&<p role="alert" className="va-error">هذا السجل غير متاح للإرسال أو ليس لديك الصلاحية.</p>}
 {!draft&&c.mode!=="production_test"&&<section className="va-panel mb-5"><div className="va-section-head"><h2>إنشاء رسالة من سجل العميل</h2></div><div className="va-action-row">{(user.isOwner||user.canBookings)&&<><Link className="va-link-button" href="/admin?section=bookings">الحجوزات</Link><Link className="va-link-button" href="/admin?section=jobs">المونتاج</Link><Link className="va-link-button" href="/admin?section=hours">رصيد الساعات</Link></>}{(user.isOwner||user.canQuotations)&&<Link className="va-link-button" href="/admin/quotations">عروض الأسعار</Link>}</div></section>}
 {c.productionDiagnosticRetry&&user.isOwner&&<p className="va-muted mb-3">محاولة تشخيصية واحدة فقط لنفس الرقم بعد فشل الاختبار السابق. لا تعِد الإرسال، وراجع كود الخطأ في سجل الإرسال.</p>}
 <WhatsAppComposer key={(draft?.id??"none")+"-"+(draft?.kind??"none")} draft={draft} mode={c.mode} testRecipient={(c.mode==="test"||c.mode==="production_test")&&user.isOwner?c.testRecipient:null} testBody={c.mode==="production_test"&&user.isOwner?messageBody("booking_confirmed",productionTestParams):c.mode==="test"&&user.isOwner?"Meta Hello World — لا تحتوي على أي بيانات عميل.":""} owner={user.isOwner}/>
 <section className="va-panel"><div className="va-section-head"><h2>سجل الإرسال</h2><span className="va-muted">آخر {rows.length} محاولة</span></div>
 {!rows.length?<p className="va-empty">لا توجد محاولات إرسال بعد.</p>:<div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th>الرسالة</th><th>المستلم</th><th>الحالة</th><th>الوقت</th><th>التقدير</th></tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-t border-neutral-800"><td className="p-2">{isKind(r.kind)?templates[r.kind].label:"اختبار"}</td><td dir="ltr">••••{r.recipient.slice(-4)}</td><td>{statusLabels[r.status]??r.status}{r.errorCode?" ("+r.errorCode+")":r.status==="failed"?" — كود الخطأ غير متاح":null}</td><td>{r.createdAt.toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</td><td dir="ltr">{(r.estimatedMicros/1e6).toFixed(4)} USD</td></tr>)}</tbody></table></div>}</section></AdminShell>
}
