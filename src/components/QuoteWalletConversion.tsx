"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {convertQuoteToWallet} from "@/lib/wallet-admin";
export default function QuoteWalletConversion({id,total,service,hours,days}:{id:string;total:number;service:string;hours:number;days:number}){
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState("");const router=useRouter();
 return <details className="va-panel w-full" dir="rtl"><summary className="cursor-pointer font-bold">تحويل إلى رصيد ساعات</summary><p className="va-muted">{service} · {hours} ساعة · {days} يوم · {(total/100).toLocaleString("en-EG")} جنيه</p>
 <form className="grid gap-3 sm:grid-cols-2 mt-2" onSubmit={async e=>{e.preventDefault();if(busy)return;const f=new FormData(e.currentTarget);setBusy(true);setNotice("");try{const r=await convertQuoteToWallet({quoteId:id,customerPhone:f.get("phone"),customerEmail:f.get("email"),paymentConfirmed:f.get("paid")==="on",payment:{method:f.get("method"),reference:f.get("reference")}});setNotice("error" in r?r.error??"تعذر التحويل":"تم إنشاء الباقة");if("ok" in r)router.refresh()}catch{setNotice("تعذر التحويل")}finally{setBusy(false)}}}>
 <label>الموبايل<input className="w-full bg-neutral-950 border border-neutral-700 p-2 rounded" name="phone" required inputMode="tel"/></label><label>البريد<input className="w-full bg-neutral-950 border border-neutral-700 p-2 rounded" name="email" type="email" required/></label>
 <label>طريقة الدفع<select name="method" required className="w-full bg-neutral-950 border border-neutral-700 p-2 rounded"><option value="">اختر</option><option value="cash">نقدي</option><option value="instapay">InstaPay</option><option value="bank_transfer">تحويل بنكي</option><option value="card">بطاقة</option><option value="wallet">محفظة</option><option value="other">أخرى</option></select></label><label>مرجع العملية<input className="w-full bg-neutral-950 border border-neutral-700 p-2 rounded" name="reference" maxLength={120}/></label>
 <label className="sm:col-span-2"><input type="checkbox" name="paid" required/> تأكيد استلام مبلغ الكوتيشن كاملًا، شامل أي عربون سابق</label><button className="va-primary" disabled={busy}>إنشاء الباقة المدفوعة</button><span role="status">{notice}</span></form></details>;
}
