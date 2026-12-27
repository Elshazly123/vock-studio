"use client";
import {useEffect,useRef,useState,useId,type FormEvent} from "react";
import Link from "next/link";
import {sendConversionEvent} from "@/lib/conversion-client";
import type {ChatMessage} from "@/lib/chat-policy";
import "./chat-widget.css";
type Action={label:string;href:string;kind?:string;external?:boolean};
type Turn=ChatMessage&{mode?:"ai"|"local"|"unavailable";actions?:Action[];error?:boolean};
export default function ChatWidget({ar,owner=false}:{ar:boolean;owner?:boolean}){
 const t=(a:string,b:string)=>ar?a:b,id=useId();
 const [open,setOpen]=useState(false),[turns,setTurns]=useState<Turn[]>([]),[draft,setDraft]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const input=useRef<HTMLTextAreaElement>(null),button=useRef<HTMLButtonElement>(null),end=useRef<HTMLDivElement>(null),active=useRef<AbortController|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 useEffect(()=>{if(open){input.current?.focus();end.current?.scrollIntoView({block:"nearest"})}},[open]);
 useEffect(()=>{if(open)end.current?.scrollIntoView({block:"nearest"})},[turns,busy,error,open]);
 const track=(event:"assistant"|"assistant_booking"|"assistant_quote")=>{if(!owner&&!new URLSearchParams(location.search).has("preview"))void sendConversionEvent(event)};
 function close(){setOpen(false);button.current?.focus()}
 function clear(){active.current?.abort();active.current=null;setBusy(false);setTurns([]);setDraft("");setError("");input.current?.focus()}
 function toggle(){if(open)close();else{setOpen(true);track("assistant")}}
 async function send(override?:string){
  const value=(override??draft).trim();if(!value||value.length>600||active.current)return;
  const next:Turn[]=[...turns,{role:"user",content:value}];
  // Only successful alternating turns are sent; failed requests are not included.
  const history=turns.filter(m=>!m.error);
  const messages=[...history.slice(-4),{role:"user" as const,content:value}].map(m=>({role:m.role,content:m.content}));
  const controller=new AbortController();active.current=controller;setTurns(next);setDraft("");setError("");setBusy(true);
  try{
   const r=await fetch(owner?"/admin/ai/chat":"/api/assistant/chat",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({locale:ar?"ar":"en",messages}),signal:controller.signal});
   const j=await r.json();
   if(!r.ok||typeof j.reply!=="string"||!["ai","local","unavailable"].includes(j.mode)){
    if(j.error==="privacy")throw Error(t("متكتبش رقم تليفون أو بريد أو بيانات دفع أو رمز سري في المحادثة.","Please remove phone numbers, emails, payment details and secrets."));
    if(r.status===429)throw Error(t("وصلت لحد المحادثات مؤقتًا. حاول بعد شوية.","Chat limit reached. Try again later."));
    if(r.status===403)throw Error(t("المساعد أو القسم ده مش متاح حاليًا.","This assistant or topic is currently unavailable."));
    throw Error(t("تعذر الرد. جرّب مرة تانية.","Couldn't respond. Please retry."));
   }
   if(active.current===controller)setTurns([...next,{role:"assistant",content:j.reply,mode:j.mode,actions:Array.isArray(j.actions)?j.actions:[]}]);
  }catch(e){
   if(active.current===controller&&!controller.signal.aborted){setTurns(turns);setDraft(value);setError(e instanceof Error?e.message:t("تعذر الرد مؤقتًا.","Temporarily unavailable."))}
  }finally{if(active.current===controller){active.current=null;setBusy(false)}}
 }
 const prompts=owner?[t("إيه أهم حاجة أراجعها النهارده؟","What should I review today?"),t("أخبار الحجوزات إيه؟","How are bookings looking?"),t("فيه تحصيل متأخر؟","Any outstanding balances?")]:[t("إيه خدمات الاستوديو؟","What services do you offer?"),t("عايز أصور ريلز","I want to shoot reels"),t("عايز أعرف نظام الحجز","How do I book?")];
 return <div className={"vock-chat "+(owner?"vock-chat-owner":"")} data-open={open} dir={ar?"rtl":"ltr"}>
  {open&&<section id={id} role="dialog" aria-modal="false" aria-label={t(owner?"مدير VOCK الذكي":"مساعد VOCK الذكي",owner?"VOCK Studio manager":"VOCK AI assistant")} className="vc-panel" onKeyDown={e=>{if(e.key==="Escape")close()}}>
   <header className="vc-header"><div className="vc-avatar" aria-hidden="true">V<span>✦</span></div><div className="vc-heading"><strong>{owner?t("مدير الاستوديو الذكي","Studio AI Manager"):t("مساعد VOCK","VOCK Assistant")}</strong><small>{t("مساعد بالذكاء الاصطناعي","AI assistant")}</small></div><button type="button" onClick={clear} className="vc-icon" aria-label={t("محادثة جديدة","New conversation")} title={t("محادثة جديدة","New conversation")}>↻</button><button type="button" onClick={close} className="vc-icon" aria-label={t("إغلاق المحادثة","Close conversation")}>×</button></header>
   <div className="vc-conversation" role="log" aria-live="polite" aria-relevant="additions">
    <div className="vc-msg vc-assistant"><span className="vc-name">VOCK</span><p>{owner?t("أهلًا! أنا مساعدك الذكي. اسألني عن الحجوزات أو التحصيل أو المونتاج، ونراجع الأرقام سوا.","Hi! Ask me about bookings, collections or editing and we'll review the studio's numbers."):t("أهلًا بيك في VOCK! قولّي محتاج تصور إيه، وأنا أساعدك تختار الخدمة المناسبة وتعرف أسعارنا وخطوات الحجز.","Welcome to VOCK! Tell me what you want to shoot. I'll help you find the right service, prices and booking steps.")}</p></div>
    {!turns.length&&!busy&&<div className="vc-prompts">{prompts.map(s=><button type="button" key={s} onClick={()=>void send(s)}>{s}</button>)}</div>}
    {turns.map((m,i)=><div key={i} className={"vc-msg "+(m.role==="user"?"vc-user":"vc-assistant")}>
     {m.role==="assistant"&&<span className="vc-name">{m.mode==="ai"?"VOCK · GPT-5 mini":t(m.mode==="unavailable"?"رد محلي مؤقت · النموذج غير متاح":"رد محلي · بدون AI",m.mode==="unavailable"?"Local fallback · AI unavailable":"Local response · no AI")}</span>}
     <p dir="auto">{m.content}</p>
     {m.actions?.length? <div className="vc-actions">{m.actions.filter(a=>typeof a.href==="string"&&(a.external?/^https:\/\/wa\.me\/[0-9]+(?:\?.*)?$/.test(a.href):/^\/(?!\/)/.test(a.href))).map((a,n)=>a.external?<a key={n} href={a.href} target="_blank" rel="noopener noreferrer" onClick={()=>track("assistant_quote")}>{a.label}</a>:<Link key={n} href={a.href} onClick={()=>{if(a.kind==="book")track("assistant_booking");if(a.kind==="quote")track("assistant_quote");close()}}>{a.label}</Link>)}</div>:null}
    </div>)}
    {busy&&<div className="vc-msg vc-assistant vc-thinking">{t("براجع المعلومات…","Checking…")}<span aria-hidden="true">•••</span></div>}
    {error&&<p role="alert" className="vc-error">{error}</p>}
    <div ref={end}/>
   </div>
   <div className="vc-compose"><p className="vc-privacy">{owner?t("نص المحادثة والمؤشرات المجمعة المسموح بها قد تُرسل للنموذج. لا تدخل بيانات شخصية أو أسرارًا. المحادثة لا تُحفظ داخل الموقع.","Chat text and permitted aggregate metrics may be sent to the model. No personal data or secrets. The website doesn't save chat history."):t("نص المحادثة قد يُرسل للنموذج. متشاركش بيانات شخصية أو دفع. المحادثة لا تُحفظ داخل الموقع.","Chat text may be sent to the model. Don't share personal or payment data. The website doesn't save chat history.")}</p>
    <form onSubmit={(e:FormEvent)=>{e.preventDefault();void send()}}><textarea ref={input} value={draft} maxLength={600} rows={2} placeholder={t("اكتب رسالتك…","Write a message…")} aria-label={t("رسالتك","Your message")} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send()}}}/><button type="submit" disabled={busy||!draft.trim()} aria-label={t("إرسال","Send")}>{t("إرسال","Send")}</button></form>
    <Link href={owner?"/admin/ai":ar?"/assistant?lang=ar":"/assistant?lang=en"} onClick={close} className="vc-details">{owner?t("التقارير والإعدادات","Reports & settings"):t("عرض الأسعار والترشيحات المفصلة","Detailed pricing & recommendations")}</Link>
   </div>
  </section>}
  <button ref={button} type="button" className="vc-launch" aria-expanded={open} aria-controls={open?id:undefined} aria-label={t(owner?"مدير VOCK الذكي":"مساعد VOCK",owner?"VOCK Studio AI Manager":"VOCK Assistant")} onClick={toggle}><span className="vc-launch-icon" aria-hidden="true">✦</span><span>{owner?t("مدير VOCK","VOCK Manager"):t("اسأل VOCK","Ask VOCK")}</span></button>
 </div>
}
