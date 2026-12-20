"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {loadWalletAdminHistory} from "@/lib/wallet-admin";
import {formatInTimeZone} from "date-fns-tz";
import {formatEGP} from "@/lib/types";
const labels:Record<string,string>={purchase:"شراء",redeem:"خصم جلسة",restore:"استرجاع",adjust_debit:"زيادة مدة",adjust_credit:"تقليل مدة",payment:"تحصيل",refund:"استرداد",sold:"بيع الباقة",freeze:"تجميد",resume:"إعادة تفعيل",extend:"تمديد صلاحية",close:"إغلاق",code_issued:"إصدار كود",reminder_contacted:"تأكيد إرسال تذكير يدوي"};
export default function WalletAdminHistory({walletId}:{walletId:string}){
 const [kind,setKind]=useState<"hours"|"payments"|"events">("hours"),[page,setPage]=useState(0),[result,setResult]=useState<Awaited<ReturnType<typeof loadWalletAdminHistory>>|null>(null),[error,setError]=useState(false);
 useEffect(()=>{let live=true;setResult(null);setError(false);loadWalletAdminHistory({id:walletId,kind,page}).then(r=>{if(live)setResult(r)}).catch(()=>{if(live)setError(true)});return()=>{live=false}},[walletId,kind,page]);
 return <section dir="rtl" className="mt-2 rounded-lg bg-neutral-900 border border-neutral-700 p-3 space-y-3"><div className="grid grid-cols-3 gap-1">{([["hours","الساعات"],["payments","المدفوعات"],["events","التعديلات"]] as const).map(([k,label])=><button key={k} type="button" aria-pressed={kind===k} className={kind===k?"va-primary":"va-link-button"} onClick={()=>{setKind(k);setPage(0)}}>{label}</button>)}</div>
 {error?<p role="alert" className="text-red-300">تعذر تحميل السجل.</p>:!result?<p role="status" className="va-muted">جاري التحميل…</p>:!result.rows.length?<p className="va-muted">لا توجد حركات.</p>:result.rows.map(r=><div key={r.id} className="border-b border-neutral-700 pb-2"><div className="flex justify-between flex-wrap gap-2"><strong>{labels[r.kind]??r.kind}</strong>{r.hours!==null?<span>{r.hours} ساعة</span>:r.amountCents!==null?<span>{formatEGP(r.amountCents/100)}</span>:null}</div><p className="text-xs text-neutral-400">{formatInTimeZone(new Date(r.createdAt),"Africa/Cairo","yyyy-MM-dd HH:mm")} · {r.actor}</p>{r.method&&<p className="text-xs">{r.method} · {r.reference||"—"}</p>}{r.reason&&<p className="text-xs text-neutral-400">{r.reason}</p>}{r.bookingId&&<Link className="va-link-button" href={"/admin?section=bookings&booking="+encodeURIComponent(r.bookingId)}>فتح الحجز</Link>}</div>)}
 <div className="flex justify-between items-center"><button className="va-link-button" disabled={!result||page===0} onClick={()=>setPage(p=>p-1)}>السابق</button><span className="text-xs text-neutral-400">{page+1}</span><button className="va-link-button" disabled={!result?.more} onClick={()=>setPage(p=>p+1)}>التالي</button></div></section>;
}
