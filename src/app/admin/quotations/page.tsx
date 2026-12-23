import AdminShell from "@/components/AdminShell";
import Link from "next/link";
import {recordId} from "@/lib/booking-rules";
import {getLocale} from "@/lib/locale";
import {QuoteBooking} from "@/components/StudioBoard";
import { redirect } from "next/navigation";
import { getAccountSession } from "@/lib/session";
import { getDepositPolicy } from "@/lib/deposit-policy";
import { prisma } from "@/lib/prisma";
import { effectiveQuoteStatus,type QuoteStatus,type QuoteTemplate } from "@/lib/quotation-policy";
import { cancelQuotation,deleteDraftQuotation } from "@/lib/quotation-actions";
import { formatInTimeZone } from "date-fns-tz";
import QuoteWalletConversion from "@/components/QuoteWalletConversion";
import QuotationDraft from "@/components/QuotationDraft";
export const dynamic="force-dynamic";
export default async function QuotationPage({searchParams}:{searchParams:Promise<{edit?:string;new?:string;focus?:string;filter?:string;reelPackage?:string;delete?:string}>}){
 const session=await getAccountSession();
 if(!session)redirect("/admin/login");
 if(session.mustChangePassword)redirect("/admin/account");
 if(!session.isOwner&&!session.canQuotations)redirect("/admin");
 const params=await searchParams;const draftToDelete=recordId.safeParse(params.delete).success?await prisma.quotation.findFirst({where:{id:params.delete,status:"draft"},select:{id:true,reference:true,client:true}}):null;const edit=recordId.safeParse(params.edit).success?params.edit:undefined,creating=params.new,focus=recordId.safeParse(params.focus).success?params.focus:undefined,filter=params.filter;
 const locale=await getLocale(), ar=locale==="ar";
 const t=(a:string,b:string)=>ar?a:b;
 const policy=await getDepositPolicy();
 const acceptedIds=filter==="accepted"&&!focus?await prisma.$queryRaw<{id:string}[]>`SELECT q.id FROM public."Quotation" q LEFT JOIN public."StudioQuote" l ON l.quote=q.id LEFT JOIN public."HoursWalletInfo" w ON w."quoteId"=q.id WHERE q.status='accepted' AND l.quote IS NULL AND w."quoteId" IS NULL ORDER BY q."createdAt" DESC LIMIT 100`:[];
 const quotes=await prisma.quotation.findMany({where:{archivedAt:null,...(focus?{id:focus}:filter==="accepted"?{id:{in:acceptedIds.map(q=>q.id)}}:filter==="expired"?{status:{in:["sent","viewed"]},expiresAt:{gte:new Date(Date.now()-7*86400000),lte:new Date()}}:{})},orderBy:{createdAt:"desc"},take:100,select:{id:true,reference:true,client:true,project:true,total:true,status:true,expiresAt:true,token:true,walletServiceKey:true,walletHours:true,walletValidityDays:true}});
 const q=edit?await prisma.quotation.findFirst({where:{id:edit,status:"draft"}}):null;
 const [sets,cats,links,walletLinks]=await Promise.all([prisma.set.findMany({where:{isActive:true},select:{id:true,name:true}}),prisma.pricingCategory.findMany({where:{isActive:true},select:{id:true,label:true}}),prisma.studioQuote.findMany({where:{quote:{in:quotes.map(x=>x.id)}}}),prisma.hoursWalletInfo.findMany({where:{quoteId:{in:quotes.map(x=>x.id)}},select:{quoteId:true,walletId:true}})]);
 const initial=q?{id:q.id,reference:q.reference,template:q.template as QuoteTemplate,client:q.client,project:q.project,validUntil:formatInTimeZone(q.expiresAt,"Africa/Cairo","yyyy-MM-dd"),terms:q.terms,rows:(q.lines as {name:string;quantity:number;unitPrice:number}[]).map((r,i)=>({id:i+1,name:r.name,quantity:String(r.quantity),price:String(r.unitPrice/100)})),discount:String(q.discount/100),deposit:String(q.depositPercent),wallet:q.walletServiceKey&&q.walletHours&&q.walletValidityDays?{serviceKey:q.walletServiceKey as "reels"|"podcast",hours:q.walletHours,validityDays:q.walletValidityDays}:null}:undefined;
 const editor=!!q||creating==="1";
 const reelPreset=!q&&creating==="1"&&recordId.safeParse(params.reelPackage).success?await prisma.reelCountOffer.findFirst({where:{id:params.reelPackage,active:true},select:{name:true,reelCount:true,sessionHours:true,price:true}}):null;
 const user={id:session.id,name:session.name,username:session.username,isOwner:session.isOwner,canBookings:session.canBookings,canSets:session.canSets,canPricing:session.canPricing,canTeam:session.canTeam,canSettings:session.canSettings,canPortfolio:session.canPortfolio,canQuotations:session.canQuotations};
 const statusText:Record<string,[string,string]>={draft:["مسودة","Draft"],sent:["تم الإرسال","Sent"],viewed:["تمت المشاهدة","Viewed"],accepted:["مقبول","Accepted"],expired:["منتهي","Expired"],cancelled:["ملغي","Cancelled"]};
 return <AdminShell user={user} locale={locale} active="quotations">
  <div className="va-pageintro mb-6"><div><p className="va-muted">{t("المبيعات","Sales")}</p><h1>{editor?(q?t("تعديل عرض السعر","Edit quotation"):t("إنشاء عرض سعر","Create quotation")):t("عروض الأسعار","Quotations")}</h1><p>{t("إدارة عروض العملاء ومتابعة حالتها وتحويل المقبول إلى حجز.","Manage proposals, track status and convert accepted quotes to bookings.")}</p></div>
  {editor?<Link href="/admin/quotations" className="va-link-button">{t("كل العروض","All quotations")}</Link>:<Link href="/admin/quotations?new=1" className="va-primary">+ {t("عرض جديد","New quotation")}</Link>}</div>
  {draftToDelete&&<section className="va-panel mb-5"><h2>تأكيد حذف المسودة</h2><p>هل تريد حذف مسودة عرض {draftToDelete.reference} للعميل {draftToDelete.client} من القائمة؟ ستُحفظ في الأرشيف لأمان البيانات. العروض المرسلة لا تُحذف.</p><div className="va-action-row"><form action={async()=>{"use server";await deleteDraftQuotation(draftToDelete.id);redirect("/admin/quotations")}}><button className="va-link-button text-red-300">تأكيد الحذف</button></form><Link href="/admin/quotations" className="va-link-button">رجوع</Link></div></section>}
  {edit&&!q&&<p role="alert" className="va-error">{t("المسودة غير متاحة للتعديل. يمكنك إنشاء عرض جديد.","This draft is unavailable for editing. Create a new quotation.")}</p>}
  {editor?<QuotationDraft key={q?.id??"new"} defaultDeposit={policy.standardPercent} initial={initial} reelPreset={reelPreset??undefined}/>:<section className="va-panel"><div className="va-section-head"><h2>{focus?t("العرض المحدد","Selected quotation"):filter==="accepted"?t("عروض مقبولة غير مرتبطة","Accepted unlinked quotes"):filter==="expired"?t("عروض منتهية حديثًا","Recently expired quotes"):t("العروض المحفوظة","Saved quotations")}</h2>{(focus||filter)&&<Link href="/admin/quotations" className="va-link-button">{t("عرض الكل","Show all")}</Link>}<span className="va-muted">{t("آخر","Latest")} {quotes.length} {t("عرض","quotes")}</span></div>
  {!quotes.length&&<p className="va-empty">{t("لا توجد عروض محفوظة. أنشئ أول عرض سعر.","No saved quotations. Create your first quote.")}</p>}
  <div className="va-quote-list">{quotes.map(item=>{
   const status=effectiveQuoteStatus(item.status as QuoteStatus,item.expiresAt,new Date()),statusLabel=statusText[status]??[status,status];
   return <article key={item.id} className="va-quote-item"><div className="va-quote-main"><div><small dir="ltr">{item.reference}</small><strong dir="auto">{item.client}</strong><small dir="auto">{item.project}</small></div><div><span className="va-status" data-status={status==="accepted"?"confirmed":status==="cancelled"||status==="expired"?"cancelled":status}>{statusLabel[ar?0:1]}</span><strong>{new Intl.NumberFormat(ar?"ar-EG":"en-EG",{style:"currency",currency:"EGP",maximumFractionDigits:2}).format(item.total/100)}</strong></div></div>
   <div className="va-action-row">{status==="draft"&&<Link className="va-link-button" href={"/admin/quotations?edit="+item.id}>{t("تعديل","Edit")}</Link>}
   {status==="draft"&&<Link href={"/admin/quotations?delete="+item.id} className="va-link-button text-red-300">حذف المسودة</Link>}
   {["sent","viewed","accepted"].includes(status)&&<a className="va-link-button" href={"/quote/"+item.token}>{t("رابط العميل","Client link")}</a>}
   {["sent","viewed","accepted"].includes(status)&&<Link className="va-link-button" href={"/admin/whatsapp?kind=quotation&id="+item.id}>{t("واتساب مباشر","Send via WhatsApp")}</Link>}
   {["draft","sent","viewed"].includes(status)&&<form action={async()=>{"use server";await cancelQuotation(item.id);}}><button className="va-link-button text-red-300">{t("إلغاء","Cancel")}</button></form>}
   {status==="accepted"&&(session.isOwner||session.canBookings)&&(walletLinks.some(l=>l.quoteId===item.id)?<Link href="/admin?section=hours" className="va-link-button">مرتبط برصيد ساعات</Link>:links.some(l=>l.quote===item.id)?<span className="va-muted">{t("مرتبط بطلب حجز","Linked to booking")}</span>:item.walletServiceKey?<QuoteWalletConversion id={item.id} total={item.total} service={item.walletServiceKey} hours={item.walletHours??0} days={item.walletValidityDays??0}/>:<QuoteBooking id={item.id} sets={sets} categories={cats.map(c=>({id:c.id,name:c.label}))}/>)}</div></article>
  })}</div></section>}
 </AdminShell>;
}


