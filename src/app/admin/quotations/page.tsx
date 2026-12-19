import AdminShell from "@/components/AdminShell";
import {getLocale} from "@/lib/locale";
import {QuoteBooking} from "@/components/StudioBoard";
import { redirect } from "next/navigation";
import { getAccountSession } from "@/lib/session";
import { getDepositPolicy } from "@/lib/deposit-policy";
import { prisma } from "@/lib/prisma";
import { effectiveQuoteStatus,type QuoteStatus,type QuoteTemplate } from "@/lib/quotation-policy";
import { cancelQuotation } from "@/lib/quotation-actions";
import { formatInTimeZone } from "date-fns-tz";
import QuotationDraft from "@/components/QuotationDraft";
export const dynamic="force-dynamic";
export default async function QuotationPage({searchParams}:{searchParams:Promise<{edit?:string}>}){
 const session=await getAccountSession();
 if(!session)redirect("/admin/login");
 if(session.mustChangePassword)redirect("/admin/account");
 if(!session.isOwner&&!session.canQuotations)redirect("/admin");
 const {edit}=await searchParams;
 const policy=await getDepositPolicy();
 const quotes=await prisma.quotation.findMany({orderBy:{createdAt:"desc"},take:100});
 const q=edit?await prisma.quotation.findFirst({where:{id:edit,status:"draft"}}):null;
 const [sets,cats,links]=await Promise.all([prisma.set.findMany({where:{isActive:true},select:{id:true,name:true}}),prisma.pricingCategory.findMany({where:{isActive:true},select:{id:true,label:true}}),prisma.studioQuote.findMany({where:{quote:{in:quotes.map(x=>x.id)}}})]);
 const initial=q?{id:q.id,reference:q.reference,template:q.template as QuoteTemplate,client:q.client,project:q.project,validUntil:formatInTimeZone(q.expiresAt,"Africa/Cairo","yyyy-MM-dd"),terms:q.terms,rows:(q.lines as {name:string;quantity:number;unitPrice:number}[]).map((r,i)=>({id:i+1,name:r.name,quantity:String(r.quantity),price:String(r.unitPrice/100)})),discount:String(q.discount/100),deposit:String(q.depositPercent)}:undefined;
 return <AdminShell user={{id:session.id,name:session.name,username:session.username,isOwner:session.isOwner,canBookings:session.canBookings,canSets:session.canSets,canPricing:session.canPricing,canTeam:session.canTeam,canSettings:session.canSettings,canPortfolio:session.canPortfolio,canQuotations:session.canQuotations}} locale={await getLocale()} active="quotations"><QuotationDraft key={q?.id??"new"} defaultDeposit={policy.standardPercent} initial={initial}/><section className="mx-auto max-w-6xl p-5 text-white"><h2 className="text-xl font-bold">العروض المحفوظة</h2><a href="/admin/quotations" className="text-orange-400">عرض جديد</a>{quotes.map(item=>{
 const status=effectiveQuoteStatus(item.status as QuoteStatus,item.expiresAt,new Date());
 return <div key={item.id} className="my-2 flex flex-wrap items-center gap-3 rounded border border-neutral-700 p-3"><strong dir="auto">{item.client}</strong><span>{item.total/100} EGP</span><span>{status}</span><span>{item.reference}</span>{status==="draft"&&<a className="text-orange-400" href={"/admin/quotations?edit="+item.id}>تعديل</a>}{["sent","viewed","accepted"].includes(status)&&<a className="text-orange-400" href={"/quote/"+item.token}>رابط العميل</a>}{["draft","sent","viewed"].includes(status)&&<form action={async()=>{"use server";await cancelQuotation(item.id);}}><button className="text-red-400">إلغاء</button></form>}{status==="accepted"&&(session.isOwner||session.canBookings)&&(links.some(l=>l.quote===item.id)?<span>مرتبط بطلب حجز</span>:<QuoteBooking id={item.id} sets={sets} categories={cats.map(c=>({id:c.id,name:c.label}))}/>)}</div>})}</section></AdminShell>;
}
