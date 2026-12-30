"use client";
import {useRef,useState,type FormEvent} from "react";
import Link from "next/link";
import BulbulAvatar from "./BulbulAvatar";
import type {CustomerTopic,Language} from "@/lib/ai-assistant-policy";
import {salesServices,serviceLabel,intentsFor,intentLabel,classifyFaq,type SalesService,type SalesIntent,type SalesRequest,type SalesRecommendation} from "@/lib/sales-assistant-policy";
import type {Answer,Action} from "@/lib/ai-assistant-data";
import {sendConversionEvent} from "@/lib/conversion-client";
import type {ConversionEvent} from "@/lib/conversion-policy";
type FaqAnswer=Answer&{kind:"faq";mode:"local"};
const faqs:[CustomerTopic,string,string][]=[["catalog","أسعار الباقات","Package prices"],["location","إيجار لوكيشن","Location rental"],["reels","تصوير ريلز","Reels"],["podcast","تصوير بودكاست","Podcast"],["photography","تصوير فوتوغرافي","Photography"],["editing","المونتاج","Editing"],["booking","المواعيد والحجز","Booking & availability"],["policy","العربون والإلغاء","Deposit & cancellation"],["contact","العنوان والتواصل","Contact & address"]];
function track(event:ConversionEvent){
 if(new URLSearchParams(location.search).get("preview")==="1"||document.querySelector("[data-vock-no-analytics]"))return;
 // A successful guided interaction also establishes the assistant milestone,
 // even if the layout tracker was not hydrated before the user interacted.
 void sendConversionEvent("assistant");
 void sendConversionEvent(event);
}
const field="mt-2 block w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-3 text-neutral-100 outline-none focus:border-orange-400 disabled:opacity-50";
export default function SalesAssistant({locale,enabled,topics}:{locale:Language;enabled:boolean;topics:string[]}){
 const ar=locale==="ar",t=(a:string,b:string)=>ar?a:b;
 const services=salesServices.filter(s=>topics.includes(s));
 const [service,setService]=useState<SalesService>(services[0]??"location"),[intent,setIntent]=useState<SalesIntent>(intentsFor(services[0]??"location")[0]),[quantity,setQuantity]=useState("1"),[budget,setBudget]=useState(""),[question,setQuestion]=useState("");
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[recommendation,setRecommendation]=useState<SalesRecommendation|null>(null),[faq,setFaq]=useState<FaqAnswer|null>(null);
 const active=useRef(false);
 const money=(n:number)=>new Intl.NumberFormat(ar?"ar-EG":"en-EG",{maximumFractionDigits:2}).format(n)+t(" جنيه"," EGP");
 const quantityLabel=intent==="reels_count"?t("عدد الريلز في جلسة واحدة","Reels in one session"):intent==="session"||intent==="hours_package"?t("عدد الساعات المطلوبة (على الأقل)","Minimum hours required"):t("الكمية المطلوبة","Requested quantity");
 const reset=()=>{setRecommendation(null);setError("")};
 async function ask(input:SalesRequest){
  if(!enabled||active.current)return;
  const topic=input.kind==="recommend"?input.service:input.topic;
  if(!topics.includes(topic)){setError(t("الموضوع متوقف مؤقتًا.","This topic is temporarily disabled."));return}
  active.current=true;setBusy(true);setError("");
  if(input.kind==="recommend"){setRecommendation(null);setFaq(null)}else setFaq(null);
  try{
   const response=await fetch("/api/assistant",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(input)});
   if(!response.ok){setError(response.status===429?t("وصلت للحد المؤقت للاستفسارات؛ حاول بعد قليل.","Temporary request limit. Try again later."):response.status===403||response.status===409?t("الإعدادات تغيّرت أو الخدمة متوقفة. أعد تحميل الصفحة للمحاولة.","Settings changed or service disabled. Reload the page to retry."):t("تعذر قراءة البيانات. حاول مرة أخرى.","Could not read current data. Try again."));return}
   const result=await response.json();
   if(input.kind==="recommend"&&result.kind==="recommend"){setRecommendation(result);track("assistant_result")}
   else if(input.kind==="faq"&&result.kind==="faq"){setFaq(result);setQuestion("")}
   else setError(t("استجابة غير متاحة. حاول مرة أخرى.","Response unavailable. Try again."));
  }catch{setError(t("تعذر الاتصال. حاول مرة أخرى.","Connection failed. Try again."))}finally{setBusy(false);active.current=false}
 }
 function submit(e:FormEvent){e.preventDefault();const q=Number(quantity),b=budget.trim()?Number(budget):null;if(!Number.isInteger(q)||q<1||q>(intent==="session"?24:999)||b!==null&&(!Number.isSafeInteger(b)||b<1||b>1_000_000)){setError(t("راجع الكمية والميزانية.","Check quantity and budget."));return}void ask({kind:"recommend",locale,service,intent,quantity:q,budget:b})}
 const action=(a:Action,key:string,primary=false)=>{
  const className=(primary?"bg-orange-400 text-black hover:bg-orange-300":"border border-neutral-700 text-orange-200 hover:border-orange-400")+" inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-3 text-sm font-semibold";
  const onClick=()=>{if(a.kind==="book")track("assistant_booking");if(a.kind==="contact"||a.kind==="quote")track("assistant_quote")};
  // Internal transitions preserve the opt-in session and in-flight telemetry.
  return a.external?<a key={key} href={a.href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={className}>{a.label}</a>:<Link key={key} href={a.href} onClick={onClick} className={className}>{a.label}</Link>;
 };
 return <section dir={ar?"rtl":"ltr"} className="w-full text-neutral-100 space-y-5">
  <header className="rounded-2xl border border-orange-900/60 bg-neutral-950 p-5 sm:p-8">
   <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-mono text-xs tracking-widest text-orange-400">VOCK / STUDIO ASSISTANT</span><span className="text-xs text-neutral-300">{t("وضع البيانات المباشرة","Live-data mode")}</span></div>
   <div className="bulbul-brand-heading mt-5"><BulbulAvatar size={96} className="bulbul-portrait" motion="greet"/><div><h1 className="text-3xl font-bold sm:text-4xl">{t("بلبل | مساعدك في VOCK","Bulbul | Your VOCK guide")}</h1>
   <p className="mt-3 max-w-2xl text-sm leading-7 text-neutral-300">{t("اختار الخدمة والمدة والميزانية، ونرشحلك أقرب الباقات الحالية أو نجهز طلب عرض سعر للفريق. الأسعار من الكتالوج الفعلي؛ المساعد لا يؤكد حجزًا ولا يرسل رسائل تلقائيًا.","Choose a service, quantity and budget to find matching current packages or prepare a custom quotation request. Live catalogue pricing; no automatic bookings or messages.")}</p></div></div>
   {!enabled&&<p role="status" className="mt-4 text-orange-300">{t("المساعد متوقف مؤقتًا من الإدارة.","The assistant is temporarily disabled by management.")}</p>}
  </header>
  {enabled&&<>
   {services.length>0&&<section className="rounded-2xl border border-neutral-800 bg-neutral-950 p-5 sm:p-6">
    <h2 className="text-xl font-semibold">{t("اختار الباقة المناسبة","Find your package")}</h2>
    <form onSubmit={submit} className="mt-4 space-y-4">
     <div className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm">{t("الخدمة","Service")}<select id="sales-service" aria-label={t("الخدمة","Service")} className={field} value={service} disabled={busy} onChange={e=>{const s=e.target.value as SalesService;setService(s);setIntent(intentsFor(s)[0]);setQuantity("1");reset()}}>{services.map(s=><option key={s} value={s}>{serviceLabel(s,locale)}</option>)}</select></label>
      <label className="text-sm">{t("نوع الباقة","Package type")}<select id="sales-intent" aria-label={t("نوع الباقة","Package type")} className={field} value={intent} disabled={busy} onChange={e=>{setIntent(e.target.value as SalesIntent);setQuantity("1");reset()}}>{intentsFor(service).map(i=><option key={i} value={i}>{intentLabel(i,locale)}</option>)}</select></label>
      <label className="text-sm">{quantityLabel}<input id="sales-quantity" aria-label={quantityLabel} className={field} type="number" inputMode="numeric" min={1} max={intent==="session"?24:999} step={1} required value={quantity} disabled={busy} onChange={e=>{setQuantity(e.target.value);reset()}}/></label>
      <label className="text-sm">{t("الميزانية بالجنيه (اختياري)","Budget in EGP (optional)")}<input id="sales-budget" aria-label={t("الميزانية بالجنيه (اختياري)","Budget in EGP (optional)")} className={field} type="number" inputMode="numeric" min={1} max={1000000} step={1} placeholder={t("بدون حد","No limit")} value={budget} disabled={busy} onChange={e=>{setBudget(e.target.value);reset()}}/></label>
     </div>
     <button type="submit" disabled={busy} className="min-h-11 w-full rounded-lg bg-orange-400 px-5 py-3 font-bold text-black hover:bg-orange-300 disabled:opacity-50 sm:w-auto">{t("اعرض الباقات المناسبة","Find matching packages")}</button>
    </form>
    {recommendation&&<div aria-live="polite" className="mt-5 space-y-4 border-t border-neutral-800 pt-5">
     <p className="text-xs text-emerald-300">{t("بيانات الموقع مباشرة","Live website data")}</p><p className="text-sm leading-6 text-neutral-300">{recommendation.summary}</p>
     {recommendation.options.map((o,index)=><article key={o.id} className={"rounded-xl border p-4 "+(index===0?"border-orange-800 bg-orange-950/20":"border-neutral-800 bg-neutral-900/50")}>
      <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-base font-semibold">{o.title}</h3><p className="font-mono text-xl font-bold text-orange-300">{money(o.price)}</p></div>
      <p className="mt-2 text-sm text-neutral-300">{o.description}</p>
      {o.deposit!==null&&o.balance!==null&&<p className="mt-3 text-sm">{t("العربون المتوقع","Estimated deposit")}: <strong>{money(o.deposit)}</strong> · {t("المتبقي","Balance")}: <strong>{money(o.balance)}</strong></p>}
      {o.includes.length>0&&<ul className="mt-3 list-disc space-y-1 ps-5 text-sm text-neutral-300">{o.includes.map((i,j)=><li key={j}>{i}</li>)}</ul>}
      <div className="mt-4">{action(o.action,o.id,true)}</div>
     </article>)}
     <div>{action({...recommendation.quote,kind:"quote"},"quote",!recommendation.options.length)}</div>
    </div>}
   </section>}
   <section className="rounded-2xl border border-neutral-800 bg-neutral-950 p-5 sm:p-6">
    <h2 className="text-xl font-semibold">{t("محتاج تعرف حاجة تانية؟","Have another question?")}</h2>
    <div className="mt-4 flex flex-wrap gap-2">{faqs.filter(([v])=>topics.includes(v)).map(([v,a,b])=><button key={v} type="button" disabled={busy} onClick={()=>void ask({kind:"faq",locale,topic:v})} className="rounded-lg border border-neutral-700 px-3 py-3 text-sm hover:border-orange-400 disabled:opacity-50">{t(a,b)}</button>)}</div>
    {!!topics.length&&<form className="mt-4" onSubmit={e=>{e.preventDefault();if(question.trim())void ask({kind:"faq",locale,topic:classifyFaq(question.trim())})}}><label className="text-sm">{t("اسأل عن خدمة أو سياسة","Ask about a service or policy")}<input className={field} maxLength={280} value={question} disabled={busy} onChange={e=>setQuestion(e.target.value)} placeholder={t("مثال: سياسة العربون","e.g. Deposit policy")}/></label><button type="submit" disabled={busy||!question.trim()} className="btn-secondary mt-3">{t("اسأل","Ask")}</button></form>}
    <p className="mt-3 text-xs leading-5 text-neutral-400">{t("نحدد موضوع السؤال فقط في جهازك، ولا نخزن نص السؤال أو نرسله لأي نموذج. لا تكتب بياناتك الشخصية أو بيانات الدفع.","We classify the question on your device; its text is not stored or sent to a model. Do not enter personal or payment data.")}</p>
    {faq&&<article aria-live="polite" className="mt-5 rounded-xl border border-neutral-800 bg-neutral-900/50 p-4 space-y-3"><p className="text-xs text-emerald-300">{t("بيانات الموقع مباشرة","Live website data")}</p><p className="text-sm leading-6">{faq.summary}</p>{faq.facts.map((f,i)=><div key={i} className="flex flex-wrap justify-between gap-2 border-t border-neutral-800 pt-3 text-sm"><span className="text-neutral-300">{f.label}</span><span className="font-semibold text-orange-200">{f.value}</span></div>)}<div className="flex flex-wrap gap-2">{faq.actions.map((a,i)=>action(a,String(i)))}</div></article>}
   </section>
   {busy&&<p role="status" className="rounded-xl border border-orange-900 p-4 text-orange-200">{t("بنراجع البيانات الحالية…","Checking current data…")}</p>}
   {error&&<p role="alert" className="rounded-xl border border-red-800 p-4 text-red-200">{error}</p>}
  </>}
 </section>
}

