"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateDepositPolicy } from "@/lib/admin-actions";
import { depositFor,formatEGP,DEFAULT_DEPOSIT_POLICY,type DepositPolicyData } from "@/lib/types";
import type { Locale } from "@/lib/i18n";

export default function DepositPolicyPanel({policy,locale}:{policy:DepositPolicyData;locale:Locale}) {
 const ar=locale==="ar",router=useRouter();
 const [saved,setSaved]=useState(policy);
 const [draft,setDraft]=useState(policy);
 const [price,setPrice]=useState(400);
 const [service,setService]=useState("location");
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState(false);
 const fields: {key:keyof DepositPolicyData;ar:string;en:string;percent:boolean}[]=[
  {key:"standardPercent",ar:"نسبة العربون العامة (%)",en:"Standard deposit (%)",percent:true},
  {key:"lowLocationPercent",ar:"نسبة اللوكيشن أقل من الحد (%)",en:"Deposit for low-priced location bookings (%)",percent:true},
  {key:"locationThreshold",ar:"حد سعر اللوكيشن (جنيه)",en:"Location price threshold (EGP)",percent:false},
  {key:"minimumAmount",ar:"أقل مبلغ للعربون (جنيه) — صفر لإلغاء الحد",en:"Minimum deposit amount (EGP) — zero disables minimum",percent:false},
 ];
 const valid=fields.every(f=>Number.isFinite(draft[f.key])&&draft[f.key]>=(f.percent?1:0)&&draft[f.key]<=(f.percent?100:1000000)&&(!f.percent||Number.isInteger(draft[f.key])))&&draft.lowLocationPercent>=draft.standardPercent;
 const dirty=fields.some(f=>draft[f.key]!==saved[f.key]);
 const sample=Math.max(0,Number.isFinite(price)?price:0);
 const dep=depositFor(sample,service,valid?draft:saved);
 async function save(){
  if(!valid||busy)return;
  setBusy(true);setMessage("");setError(false);
  try{
   const res=await updateDepositPolicy(draft);
   if("error" in res){setError(true);setMessage(res.error);return;}
   setSaved(res.policy);setDraft(res.policy);
   setMessage(ar?"تم حفظ إعدادات العربون. تطبق على الحجوزات الجديدة فقط.":"Deposit settings saved. New bookings only.");
   router.refresh();
  }catch{setError(true);setMessage(ar?"تعذر الحفظ. حاول مرة أخرى.":"Could not save. Try again.");}
  finally{setBusy(false);}
 }
 return <section className="space-y-5" dir={ar?"rtl":"ltr"}>
  <header><h2 className="text-xl font-black text-neutral-50">{ar?"إعدادات العربون":"Deposit settings"}</h2><p className="mt-2 text-sm text-neutral-400">{ar?"تحكم في النسب والحدود بدون تعديل الكود. السعر بعد الخصم هو أساس الحساب، ولا تتغير الحجوزات السابقة.":"Manage rates and limits without changing code. Calculated after discounts; existing bookings are unchanged."}</p></header>
  <form onSubmit={e=>{e.preventDefault();void save();}} className="space-y-4 rounded-sm border border-neutral-800 bg-neutral-900 p-5">
   <div className="grid gap-4 sm:grid-cols-2">{fields.map(f=><label key={f.key} className="block text-sm text-neutral-300">{ar?f.ar:f.en}<input required type="number" inputMode="decimal" min={f.percent?1:0} max={f.percent?100:1000000} step={f.percent?1:0.01} value={Number.isFinite(draft[f.key])?draft[f.key]:""} onChange={e=>{setDraft({...draft,[f.key]:e.target.valueAsNumber});setMessage("");}} disabled={busy} className="mt-2 w-full rounded-sm border border-neutral-700 bg-neutral-950 px-4 py-3 text-neutral-50" /></label>)}</div>
   {!valid&&<p className="text-sm text-red-400">{ar?"راجع القيم. النسب من 1 إلى 100، ونسبة اللوكيشن لا تقل عن العامة.":"Check values. Rates must be 1–100%, and the low-location rate must not be below the standard rate."}</p>}
   <div className="flex flex-wrap gap-3"><button type="submit" disabled={!dirty||!valid||busy} className="btn-primary disabled:opacity-50">{busy?(ar?"جاري الحفظ...":"Saving..."):(ar?"حفظ إعدادات العربون":"Save deposit settings")}</button><button type="button" disabled={busy} onClick={()=>{setDraft(DEFAULT_DEPOSIT_POLICY);setMessage("");}} className="btn-secondary">{ar?"القيم الافتراضية":"Default values"}</button><button type="button" disabled={busy||!dirty} onClick={()=>{setDraft(saved);setMessage("");}} className="btn-secondary">{ar?"إلغاء التعديلات":"Discard changes"}</button></div>
   {message&&<p role="status" className={error?"text-sm text-red-400":"text-sm text-green-400"}>{message}</p>}
  </form>
  <div className="space-y-4 rounded-sm border border-orange-500/40 bg-neutral-900 p-5">
   <h3 className="font-semibold text-neutral-50">{ar?"معاينة فورية قبل الحفظ":"Live preview before saving"}</h3>
   <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm text-neutral-300">{ar?"الخدمة":"Service"}<select value={service} onChange={e=>setService(e.target.value)} className="mt-2 w-full rounded-sm border border-neutral-700 bg-neutral-950 px-3 py-3"><option value="location">{ar?"تأجير لوكيشن":"Location rental"}</option><option value="podcast">{ar?"بودكاست":"Podcast"}</option><option value="reels">{ar?"ريلز":"Reels"}</option></select></label><label className="text-sm text-neutral-300">{ar?"السعر النهائي بعد الخصم":"Final price after discount"}<input type="number" min="0" step="0.01" value={Number.isFinite(price)?price:""} onChange={e=>setPrice(e.target.valueAsNumber)} className="mt-2 w-full rounded-sm border border-neutral-700 bg-neutral-950 px-3 py-3"/></label></div>
   <div className="grid grid-cols-2 gap-3"><div><p className="text-xs text-neutral-400">{ar?"العربون":"Deposit"}</p><p className="mt-1 text-2xl font-black text-orange-400">{formatEGP(dep,locale)}</p></div><div><p className="text-xs text-neutral-400">{ar?"المتبقي":"Remaining"}</p><p className="mt-1 text-2xl font-black text-neutral-50">{formatEGP(sample-dep,locale)}</p></div></div>
   <p className="text-xs text-neutral-400">{ar?"العربون لا يتجاوز السعر النهائي مهما كان الحد الأدنى.":"The deposit is capped at the final price, regardless of the minimum amount."}</p>
  </div>
 </section>
}
