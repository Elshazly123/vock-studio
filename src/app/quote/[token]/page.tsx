import PrintQuoteButton from "@/components/PrintQuoteButton";
import { prisma } from "@/lib/prisma";
import { notFound,redirect } from "next/navigation";
import { acceptQuotation } from "@/lib/quotation-actions";
import { effectiveQuoteStatus,type QuoteStatus } from "@/lib/quotation-policy";
export const dynamic="force-dynamic";
export const metadata={title:"Private VOCK quotation",robots:{index:false,follow:false},referrer:"no-referrer" as const};
const egp=(v:number)=>new Intl.NumberFormat("en-EG",{style:"currency",currency:"EGP"}).format(v/100);
export default async function Quote({params}:{params:Promise<{token:string}>}){
 const {token}=await params;if(!/^[a-f0-9]{64}$/.test(token))notFound();
 const q=await prisma.quotation.findUnique({where:{token}});
 if(!q||["draft","cancelled"].includes(q.status))notFound();
 const now=new Date();
 const status=effectiveQuoteStatus(q.status as QuoteStatus,q.expiresAt,now);
 if(status==="sent")await prisma.quotation.updateMany({where:{id:q.id,status:"sent",expiresAt:{gt:now}},data:{status:"viewed",viewedAt:now}});
 const lines=q.lines as {name:string;quantity:number;unitPrice:number}[];
 return <main id="vock-private-quote" className="mx-auto max-w-xl rounded border border-orange-500/60 bg-neutral-950 p-6 text-white my-8"><header className="border-b border-orange-500 pb-4"><strong className="text-4xl font-black">VOCK</strong><p className="text-orange-400">{q.template==="official"?"OFFICIAL QUOTATION":"EXCLUSIVE OFFER"}</p></header><h1 className="my-4 text-xl font-bold" dir="auto">{q.client}</h1><p dir="auto">{q.project}</p><p className="text-xs break-all">{q.reference}</p><p>Valid until: {q.expiresAt.toLocaleDateString("en-GB",{timeZone:"Africa/Cairo"})}</p><table className="my-4 w-full text-sm"><thead><tr><th align="left">Service</th><th>Qty</th><th align="right">Amount</th></tr></thead><tbody>{lines.map((r,i)=><tr key={i} className="border-b border-neutral-800"><td dir="auto" className="py-3">{r.name}</td><td align="center">{r.quantity}</td><td align="right">{egp(r.unitPrice*r.quantity)}</td></tr>)}</tbody></table><p>Standard price: {egp(q.subtotal)}</p><p>Discount: {egp(q.discount)}</p><p className="my-3 text-3xl font-black text-orange-400">{egp(q.total)}</p><p>Deposit: {egp(q.deposit)}</p><p>Balance: {egp(q.balance)}</p><p className="my-4 whitespace-pre-wrap" dir="auto">{q.terms}</p>{["sent","viewed"].includes(status)?<form action={async()=>{"use server";await acceptQuotation(token);redirect("/quote/"+token);}}><p className="text-sm my-2">الموافقة على العرض لا تعني تأكيد الحجز أو الدفع.</p><button className="w-full rounded bg-orange-600 p-3 font-bold">قبول العرض</button></form>:<p className="text-orange-400">{status==="accepted"?"تم قبول العرض، سيتم تنسيق الحجز مع الاستوديو.":"انتهت صلاحية العرض"}</p>}<PrintQuoteButton/><footer className="mt-6 border-t border-neutral-700 pt-3 text-center">VOCK STUDIO · vockstudio.com</footer></main>;
}
