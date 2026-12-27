"use client";
import {useState,useRef,type FormEvent} from "react";
import {customerTopic,type Language,type ManagerTopic} from "@/lib/ai-assistant-policy";
type Fact={label:string;value:string};
type Answer={summary:string;facts:Fact[];actions:{label:string;href:string}[];mode:"local"|"ai"|"unavailable";advice:string|null};
type Conversation={question:string;answer:Answer};
const managerButtons:[ManagerTopic,string,string][]=[["overview","الملخص التنفيذي","Executive overview"],["bookings","الحجوزات والمواعيد","Bookings"],["finance","التحصيل والمالية","Collections"],["quotations","عروض الأسعار","Quotations"],["editing","CRM والمونتاج","CRM & editing"],["marketing","التسويق والتحويلات","Marketing & conversions"],["health","الأعطال","System health"]];
const customerButtons=[["أسعار الباقات","Package prices"],["تصوير بودكاست","Podcast"],["تصوير ريلز","Reels"],["إيجار لوكيشن","Location rental"],["المواعيد والحجز","Booking"],["العربون والإلغاء","Deposit & cancellation"],["العنوان والتواصل","Contact & address"]];
export default function StudioAssistant({mode,locale,modelEnabled,enabled,topics}:{mode:"manager"|"customer";locale:Language;modelEnabled:boolean;enabled:boolean;topics:string[]}){
 const ar=locale==="ar",t=(a:string,b:string)=>ar?a:b,manager=mode==="manager";
 const [question,setQuestion]=useState(""),[history,setHistory]=useState<Conversation[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const active=useRef(false);
 const endpoint=manager?"/admin/ai/ask":"/api/assistant";
 async function ask(label:string,topic?:ManagerTopic){
  if(active.current||!enabled)return;active.current=true;setBusy(true);setError("");
  try{
   const response=await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(manager?{locale,topic}:{locale,question:label})});
   if(!response.ok){const failure=await response.json().catch(()=>({}));setError(failure.error==="disabled"?t("الموضوع أو المساعد متوقف مؤقتًا.","This topic or assistant is disabled."):response.status===429?t("وصلت لحد الاستخدام المؤقت. حاول بعد قليل.","Temporary limit reached. Try later."):response.status===403?t("الجلسة غير مصرح بها. سجل الدخول مجددًا.","Session not authorised. Sign in again."):t("المساعد غير متاح مؤقتًا. حاول مرة أخرى.","Assistant temporarily unavailable. Try again."));return}
   const answer=await response.json() as Answer;
   setHistory(prev=>[...prev.slice(-4),{question:label,answer}]);setQuestion("");
  }catch{setError(t("تعذر الاتصال. حاول مرة أخرى.","Connection failed. Try again."))}finally{active.current=false;setBusy(false)}
 }
 function submit(e:FormEvent){e.preventDefault();if(question.trim()&&!manager)void ask(question.trim())}
 return <section dir={ar?"rtl":"ltr"} className="mx-auto w-full max-w-5xl text-neutral-100">
  <div className="rounded-2xl border border-orange-900/60 bg-neutral-950 p-5 sm:p-8">
   <div className="flex flex-wrap items-center justify-between gap-3"><span className="font-mono text-xs font-semibold tracking-widest text-orange-400">VOCK / {manager?"MANAGER":"STUDIO ASSISTANT"}</span><span className="rounded-full border border-neutral-700 px-3 py-1 text-xs text-neutral-300">{modelEnabled?t("النموذج مفعّل","Model enabled"):t("وضع البيانات المباشرة","Live-data mode")}</span></div>
   <h1 className="mt-5 text-3xl font-bold sm:text-4xl">{manager?t("مدير VOCK","VOCK AI Manager"):t("مساعد VOCK Studio","VOCK Studio Assistant")}</h1>
   <p className="mt-3 max-w-2xl text-sm leading-7 text-neutral-300">{manager?t("راجع مؤشرات الاستوديو واقتراحات التشغيل من بيانات الموقع الحالية. القراءة فقط؛ المالك هو من يتخذ القرار.","Review studio metrics and operational recommendations from current data. Read-only; the owner makes decisions."):t("اسأل عن الخدمات والأسعار والباقات والحجز. الأسعار تُقرأ من الكتالوج الحالي، ولا يتم تأكيد الحجز من المحادثة.","Ask about services, packages, prices and booking. Prices come from the current catalogue; chat does not confirm bookings.")}</p>
   <div className="mt-5 flex flex-wrap gap-2">{enabled&&(manager?managerButtons.filter(([v])=>topics.includes(v)).map(([v,a,b])=><button key={v} type="button" disabled={busy} onClick={()=>void ask(t(a,b),v)} className="rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-3 text-sm font-semibold hover:border-orange-400 disabled:opacity-50">{t(a,b)}</button>):customerButtons.filter(([a,b])=>topics.includes(customerTopic(t(a,b)))).map(([a,b])=><button key={b} type="button" disabled={busy} onClick={()=>void ask(t(a,b))} className="rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-3 text-sm font-semibold hover:border-orange-400 disabled:opacity-50">{t(a,b)}</button>))}</div>
   {!enabled&&<p className="mt-4 text-orange-300" role="status">{t("المساعد متوقف مؤقتًا من الإدارة.","The assistant is temporarily disabled by management.")}</p>}
   {!manager&&enabled&&<form onSubmit={submit} className="mt-5"><label htmlFor="studio-question" className="block text-sm font-medium">{t("اسأل عن خدمة","Ask about a service")}</label><div className="mt-2 flex gap-2"><input id="studio-question" maxLength={280} value={question} onChange={e=>setQuestion(e.target.value)} placeholder={t("مثال: أسعار تصوير الريلز","e.g. Reels packages")} className="min-w-0 flex-1 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-3 outline-none focus:border-orange-400"/><button type="submit" disabled={busy||!question.trim()} className="rounded-xl bg-orange-400 px-5 font-bold text-black disabled:opacity-50">{t("اسأل","Ask")}</button></div><p className="mt-2 text-xs text-neutral-400">{t("لا تكتب اسمك أو رقمك أو بيانات الدفع. المساعد يفهم موضوع السؤال فقط؛ لا تُحفظ المحادثات.","Do not enter your name, phone or payment details. The assistant identifies the topic only; conversations are not stored.")}</p></form>}
  </div>
  <div aria-live="polite" className="mt-5 space-y-4">
   {busy&&<p role="status" className="rounded-xl border border-orange-900 bg-neutral-950 p-4 text-orange-200">{t("بنراجع البيانات الحالية…","Checking current data…")}</p>}
   {error&&<p role="alert" className="rounded-xl border border-red-800 bg-neutral-950 p-4 text-red-200">{error}</p>}
   {enabled&&!history.length&&!busy&&<div className="rounded-2xl border border-neutral-800 p-8 text-center text-neutral-400">{t("اختار سؤالًا للبدء.","Choose a question to get started.")}</div>}
   {history.slice().reverse().map(({question:q,answer},i)=><article key={i} className="rounded-2xl border border-neutral-800 bg-neutral-950 p-5 sm:p-7"><div className="mb-3 flex flex-wrap justify-between gap-2"><h2 className="font-bold text-orange-300">{q}</h2><span className="text-xs text-neutral-400">{answer.mode==="ai"?t("بيانات الموقع + اقتراح AI","Site data + AI suggestion"):answer.mode==="unavailable"?t("بيانات الموقع · النموذج غير متاح","Site data · model unavailable"):t("بيانات الموقع مباشرة","Direct site data")}</span></div><p className="text-sm leading-7 text-neutral-200">{answer.summary}</p>{answer.facts.length>0&&<div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{answer.facts.map((f,j)=><div key={j} className="min-w-0 rounded-xl border border-neutral-800 bg-neutral-900 p-3"><p className="text-xs leading-5 text-neutral-400">{f.label}</p><p className="mt-2 break-words text-lg font-bold text-neutral-100">{f.value}</p></div>)}</div>}{answer.advice&&<div className="mt-4 rounded-xl border border-orange-900 bg-orange-950/20 p-4"><h3 className="text-sm font-bold text-orange-300">{t("اقتراح الذكاء الاصطناعي (للمراجعة)","AI suggestion (review before acting)")}</h3><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7">{answer.advice}</p></div>}<div className="mt-5 flex flex-wrap gap-2">{answer.actions.map(a=><a key={a.href} href={a.href} className="rounded-lg bg-orange-400 px-4 py-2 text-sm font-bold text-black hover:bg-orange-300">{a.label}</a>)}</div></article>)}
  </div>
  {history.length>0&&<button type="button" disabled={busy} className="mt-4 text-sm text-neutral-400 underline" onClick={()=>setHistory([])}>{t("مسح المحادثة من هذه الصفحة","Clear conversation on this page")}</button>}
 </section>
}
