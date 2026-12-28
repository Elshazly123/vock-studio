"use client";
import {useState} from "react";
import {dailyAnalysisLimit,type ManagerTopic} from "@/lib/ai-manager-policy";
type Option={id:ManagerTopic;ar:string;en:string};
export default function AiManagerAdvisor({locale,enabled,topics}:{locale:"ar"|"en";enabled:boolean;topics:Option[]}){
 const ar=locale==="ar",t=(a:string,b:string)=>ar?a:b;
 const [topic,setTopic]=useState<ManagerTopic>("brief");
 const [state,setState]=useState<"idle"|"loading"|"done"|"error">("idle");
 const [result,setResult]=useState(""),[asOf,setAsOf]=useState("");
 async function analyze(){
  if(!enabled||state==="loading")return;
  setState("loading");setResult("");setAsOf("");
  try{
   const response=await fetch("/admin/ai-manager/analyze",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({topic,locale}),cache:"no-store"});
   const data=await response.json();
   if(!response.ok||typeof data.answer!=="string"){
    setResult(data.error==="quota"?t("تم الوصول للحد اليومي للتحليلات. المؤشرات المباشرة ما زالت متاحة.","Daily analysis limit reached. Live indicators remain available."):t("تعذر إنشاء تحليل بالذكاء الاصطناعي. راجع المؤشرات المباشرة؛ لم تتم إعادة المحاولة تلقائيًا.","AI analysis unavailable. Review live indicators; no automatic retry."));
    setState("error");return;
   }
   setResult(data.answer);setAsOf(typeof data.asOf==="string"?data.asOf:"");setState("done");
  }catch{setResult(t("تعذر الاتصال بالتحليل الذكي. حاول لاحقًا.","Could not connect to AI analysis. Try later."));setState("error")}
 }
 return <section className="va-panel mb-5">
  <div className="va-section-head"><h2>{t("استشارة المدير الذكي","Ask the AI manager")}</h2><span className="va-status" data-status={enabled?"confirmed":"pending"}>{enabled?t("متاح","Available"):t("غير مفعّل","Not enabled")}</span></div>
  <p className="va-muted mb-4">{t("التحليل استشاري، ويستخدم الأرقام المجمّعة فقط. لن يُرسل رسائل أو يعدّل حجوزات، ولا تُرسل بيانات العملاء الشخصية للنموذج.","Advisory analysis uses aggregate metrics only. No sends, booking changes or personal customer data are sent to the model.")}</p>
  <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
   <label className="text-sm">{t("موضوع التحليل","Analysis topic")}<select className="mt-1 w-full rounded border border-neutral-700 bg-neutral-900 p-2" value={topic} disabled={!enabled||state==="loading"} onChange={e=>{setTopic(e.target.value as ManagerTopic);setState("idle");setResult("");setAsOf("")}}>{topics.map(x=><option key={x.id} value={x.id}>{ar?x.ar:x.en}</option>)}</select></label>
   <button type="button" className="va-primary self-end" disabled={!enabled||state==="loading"} onClick={analyze}>{state==="loading"?t("جارٍ التحليل…","Analyzing…"):t("حلّل الآن","Analyze now")}</button>
  </div>
  <p className="va-muted mt-3 text-xs">{t(`حد أقصى ${dailyAnalysisLimit} تحليلات يوميًا للمشروع. لا طلبات تلقائية. الأرقام المباشرة لا تعتمد على النموذج.`,`Up to ${dailyAnalysisLimit} AI analyses per UTC day across the project. No automatic requests. Live indicators do not depend on AI.`)}</p>
  {!enabled&&<p className="mt-2 text-sm text-amber-300">{t("المدير الذكي يعرض مؤشرات وتنبيهات محسوبة الآن؛ ربط النموذج لا يعمل في هذه البيئة.","The manager displays computed metrics and alerts now; model calls are disabled in this environment.")}</p>}
  {state==="loading"&&<p className="mt-4 va-muted" role="status">{t("بنراجع أحدث الأرقام…","Reviewing latest aggregates…")}</p>}
  {result&&<div className="mt-4 rounded-lg border border-neutral-700 bg-neutral-900/60 p-4" role={state==="error"?"alert":"status"}>
   {state==="done"&&<p className="mb-2 text-xs text-amber-300">{t("توصية AI — راجع الأرقام والمصادر قبل اتخاذ قرار","AI recommendation — review metrics and sources before acting")}{asOf&&" · "+new Intl.DateTimeFormat(ar?"ar-EG":"en-GB",{dateStyle:"short",timeStyle:"short",timeZone:"Africa/Cairo"}).format(new Date(asOf))}</p>}
   <p className="whitespace-pre-wrap leading-7 text-sm" dir="auto">{result}</p>
  </div>}
 </section>
}
