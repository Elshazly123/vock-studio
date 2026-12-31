"use client";
import {useEffect,useRef,useState,useId,type FormEvent} from "react";
import Link from "next/link";
import BulbulAvatar from "./BulbulAvatar";
import {sendConversionEvent} from "@/lib/conversion-client";
import type {ChatMessage} from "@/lib/chat-policy";
import "./chat-widget.css";
type Action={label:string;href:string;kind?:string;external?:boolean};
type Verified={label:string;value:string};
type Brief={day:string;sections:unknown[];unavailable:string[];alerts:{title:string;reason:string;href:string;action:string;severity:string}[]};
type Turn=ChatMessage&{verified?:Verified[];mode?:"ai"|"local"|"unavailable"|"conversation"|"limited";actions?:Action[];error?:boolean};
export default function ChatWidget({ar,owner=false}:{ar:boolean;owner?:boolean}){
 const t=(a:string,b:string)=>ar?a:b,id=useId();
 const [open,setOpen]=useState(false),[turns,setTurns]=useState<Turn[]>([]),[draft,setDraft]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [retryAt,setRetryAt]=useState(0),[retrySeconds,setRetrySeconds]=useState(0);
 const [brief,setBrief]=useState<Brief|null>(null);
 const input=useRef<HTMLTextAreaElement>(null),button=useRef<HTMLButtonElement>(null),panel=useRef<HTMLElement>(null),conversation=useRef<HTMLDivElement>(null),active=useRef<AbortController|null>(null),restoreFocus=useRef(false);
 useEffect(()=>()=>active.current?.abort(),[]);
 useEffect(()=>{
  if(!retryAt)return;
  const tick=()=>{const remaining=Math.max(0,Math.ceil((retryAt-Date.now())/1000));setRetrySeconds(remaining);if(!remaining){setRetryAt(0);setError(e=>e==="المحادثة وصلت للحد المؤقت. رسالتك لسه موجودة."||e==="Temporary conversation limit reached. Your message is preserved."?"":e)}};
  tick();const timer=window.setInterval(tick,1000);return ()=>window.clearInterval(timer);
 },[retryAt]);
 useEffect(()=>{
  if(!open||!owner)return;
  const controller=new AbortController();
  setBrief(null);
  void (async()=>{try{
   const r=await fetch("/admin/ai/ask",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({locale:ar?"ar":"en",topic:"overview"}),signal:controller.signal});
   const j=await r.json();if(r.ok&&!controller.signal.aborted&&Array.isArray(j.alerts)&&Array.isArray(j.sections)&&Array.isArray(j.unavailable))setBrief(j);
  }catch{/* The chat stays available when briefing data cannot be read. */}})();
  return ()=>controller.abort();
 },[open,owner,ar]);
 useEffect(()=>{if(open){panel.current?.focus({preventScroll:true})}else if(restoreFocus.current){restoreFocus.current=false;button.current?.focus({preventScroll:true})}},[open]);
 useEffect(()=>{if(open&&conversation.current)conversation.current.scrollTop=conversation.current.scrollHeight},[turns,busy,error,retryAt,open]);
 const track=(event:"assistant"|"assistant_booking"|"assistant_quote")=>{if(!owner&&!new URLSearchParams(location.search).has("preview"))void sendConversionEvent(event)};
 function close(){restoreFocus.current=true;setOpen(false)}
 function clear(){active.current?.abort();active.current=null;setBusy(false);setTurns([]);setDraft("");setError("");input.current?.focus()}
 function toggle(){if(open)close();else{setOpen(true);track("assistant")}}
 async function send(override?:string){
  const value=(override??draft).trim();if(!value||value.length>600||active.current||retryAt>Date.now())return;
  const next:Turn[]=[...turns,{role:"user",content:value}];
  // Only successful alternating turns are sent; failed requests are not included.
  const history=turns.filter(m=>!m.error);
  const messages=[...history.slice(-8),{role:"user" as const,content:value}].map(m=>({role:m.role,content:m.content}));
  while(messages.length>1&&new TextEncoder().encode(JSON.stringify({locale:ar?"ar":"en",messages})).byteLength>11500)messages.splice(0,2);
  const controller=new AbortController();active.current=controller;setTurns(next);setDraft("");setError("");setBusy(true);
  try{
   const r=await fetch(owner?"/admin/ai/chat":"/api/assistant/chat",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({locale:ar?"ar":"en",messages}),signal:controller.signal});
   const j=await r.json();
   if(!r.ok||typeof j.reply!=="string"||!["ai","local","unavailable","conversation","limited"].includes(j.mode)){
    if(j.error==="privacy")throw Error(t("متكتبش رقم تليفون أو بريد أو بيانات دفع أو رمز سري في المحادثة.","Please remove phone numbers, emails, payment details and secrets."));
    if(r.status===429){
     const delay=Number(j.retryAfter??r.headers.get("Retry-After"));
     const seconds=Number.isSafeInteger(delay)&&delay>0&&delay<=900?delay:60;
     if(active.current===controller){setRetrySeconds(seconds);setRetryAt(Date.now()+seconds*1000)}
     throw Error(t("المحادثة وصلت للحد المؤقت. رسالتك لسه موجودة.","Temporary conversation limit reached. Your message is preserved."));
    }
    if(r.status===403)throw Error(t("المساعد أو القسم ده مش متاح حاليًا.","This assistant or topic is currently unavailable."));
    throw Error(t("تعذر الرد. جرّب مرة تانية.","Couldn't respond. Please retry."));
   }
   if(active.current===controller)setTurns([...next,{role:"assistant",content:j.reply,mode:j.mode,actions:Array.isArray(j.actions)?j.actions:[],verified:Array.isArray(j.verified)?j.verified:[]}]);
  }catch(e){
   if(active.current===controller&&!controller.signal.aborted){setTurns(turns);setDraft(value);setError(e instanceof Error?e.message:t("تعذر الرد مؤقتًا.","Temporarily unavailable."))}
  }finally{if(active.current===controller){active.current=null;setBusy(false)}}
 }
 const prompts=owner?[t("رتب أولويات النهارده","Prioritize today's work"),t("ازاي نزود المبيعات؟","How can we grow sales?"),t("موقف التارجت الشهري إيه؟","What is our monthly target progress?"),t("حلل الحجوزات والتحصيل","Analyze bookings and collections"),t("فرص إعادة الحجز إيه؟","Any repeat-booking opportunities?")]:[t("عايز محتوى يزود مبيعاتي","I want content that grows my sales"),t("ساعدني أختار الباقة الأنسب","Help me choose the right package"),t("عايز أشوف شغلكم السابق","Show me your previous work")];
 return <div className={"vock-chat "+(owner?"vock-chat-owner":"")} data-open={open} dir={ar?"rtl":"ltr"}>
  {open&&<section id={id} role="dialog" aria-modal="false" aria-label={t(owner?"بلبل - مدير الاستوديو":"بلبل - مساعد VOCK",owner?"Bulbul Studio manager":"Bulbul AI assistant")} className="vc-panel" ref={panel} tabIndex={-1} onKeyDown={e=>{if(e.key==="Escape")close()}}>
   <header className="vc-header"><BulbulAvatar size={58} className="bulbul-portrait vc-avatar" motion={busy?"thinking":"still"}/><div className="vc-heading"><strong>{t("بلبل","Bulbul")}</strong><small>{owner?t("مدير الاستوديو · VOCK","Studio manager · VOCK"):t("مستشار التصوير والحجز","Studio sales advisor")}</small></div><button type="button" onClick={clear} className="vc-icon" aria-label={t("محادثة جديدة","New conversation")} title={t("محادثة جديدة","New conversation")}>↻</button><button type="button" onClick={close} className="vc-icon" aria-label={t("إغلاق المحادثة","Close conversation")}>×</button></header>
   <div ref={conversation} className="vc-conversation" role="log" aria-live="polite" aria-relevant="additions">
    <div className="vc-welcome"><BulbulAvatar size={88} motion="greet"/><div className="vc-msg vc-assistant"><span className="vc-name">{t("بلبل","Bulbul")}</span><p>{owner?t("أنا بلبل. نبدأ بأهم قرار النهارده؟","I'm Bulbul. Let's start with today's most important decision."):t("أهلًا بيك، أنا بلبل. قولّي هدفك، وأنا أساعدك تختار التصوير المناسب.","Welcome, I'm Bulbul. Tell me your goal and I'll help you choose the right production.")}</p></div></div>
    {owner&&!turns.length&&!busy&&brief&&brief.sections.length>0&&<details className="vc-brief" open><summary>{t("تنبيهات حالية","Current alerts")}</summary>
     {brief.alerts.length?brief.alerts.slice(0,3).map((a,i)=><div className="vc-alert-item" key={i} data-severity={a.severity}><strong>{a.title}</strong><p>{a.reason}</p>{/^\/admin(?:[/?]|$)/.test(a.href)&&<Link href={a.href} onClick={close}>{a.action}</Link>}</div>):<p>{t("لا توجد تنبيهات في الأقسام المتاحة حاليًا.","No alerts in the currently available sections.")}</p>}
     {brief.unavailable.length>0&&<small>{t("بعض البيانات غير متاحة.","Some data is unavailable.")}</small>}
     <small>{brief.day} · {t("من بيانات الاستوديو مباشرة","Direct studio data")}</small>
    </details>}
    {!turns.length&&!busy&&<div className="vc-prompts">{prompts.map(s=><button type="button" disabled={retryAt>0} key={s} onClick={()=>void send(s)}>{s}</button>)}</div>}
    {turns.map((m,i)=><div key={i} className={"vc-msg "+(m.role==="user"?"vc-user":"vc-assistant")}>
     {m.role==="assistant"&&<span className="vc-name vc-msg-identity"><BulbulAvatar size={26} motion={i===turns.length-1&&!busy?"reply":"still"}/>{m.mode==="ai"?t("بلبل · اقتراح AI","Bulbul · AI suggestion"):m.mode==="conversation"?t("بلبل","Bulbul"):m.mode==="limited"?t("بلبل · متابعة مؤقتة","Bulbul · temporary guidance"):t(m.mode==="unavailable"?"بلبل · رد من البيانات · النموذج غير متاح":"بلبل · من بيانات الموقع",m.mode==="unavailable"?"Local fallback · AI unavailable":"Bulbul · studio data")}</span>}
     <p dir="auto">{m.content}</p>
     {m.verified?.length?<div className="vc-verified"><span className="vc-name">{t("ترشيحات مؤكدة من الكتالوج","Verified catalogue matches")}</span>{m.verified.map((f,n)=><div key={n}><strong>{f.label}</strong><p>{f.value}</p></div>)}</div>:null}
     {m.actions?.length? <div className="vc-actions">{m.actions.filter(a=>typeof a.href==="string"&&(a.external?/^https:\/\/wa\.me\/[0-9]+(?:\?.*)?$/.test(a.href):/^\/(?!\/)/.test(a.href))).map((a,n)=>a.external?<a key={n} href={a.href} target="_blank" rel="noopener noreferrer" onClick={()=>track("assistant_quote")}>{a.label}</a>:<Link key={n} href={a.href} onClick={()=>{if(a.kind==="book")track("assistant_booking");if(a.kind==="quote")track("assistant_quote");close()}}>{a.label}</Link>)}</div>:null}
    </div>)}
    {busy&&<div className="vc-msg vc-assistant vc-thinking"><BulbulAvatar size={34} motion="thinking"/>{t("ثواني وبراجع التفاصيل…","Checking the details…")}<span className="vc-dots" aria-hidden="true"><i/><i/><i/></span></div>}
    {retryAt>0?<p role="status" className="vc-error">{t("تقدر تكمل المحادثة بعد ","You can continue in ")}{Math.floor(retrySeconds/60)}:{String(retrySeconds%60).padStart(2,"0")}{t(" دقيقة. رسالتك محفوظة، وتقدر تستخدم روابط الموقع دلوقتي."," min. Your message is preserved; the website links are still available.")}</p>:error&&<p role="alert" className="vc-error">{error}</p>}
   </div>
   <div className="vc-compose"><p className="vc-privacy">{owner?t("نص المحادثة والمؤشرات المجمعة المسموح بها قد تُرسل للنموذج. لا تدخل بيانات شخصية أو أسرارًا. المحادثة لا تُحفظ داخل الموقع.","Chat text and permitted aggregate metrics may be sent to the model. No personal data or secrets. The website doesn't save chat history."):t("نص المحادثة قد يُرسل للنموذج. متشاركش بيانات شخصية أو دفع. المحادثة لا تُحفظ داخل الموقع.","Chat text may be sent to the model. Don't share personal or payment data. The website doesn't save chat history.")}</p>
    <form onSubmit={(e:FormEvent)=>{e.preventDefault();void send()}}><textarea ref={input} value={draft} maxLength={600} rows={2} placeholder={t("اكتب رسالتك…","Write a message…")} aria-label={t("رسالتك","Your message")} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send()}}}/><button type="submit" disabled={busy||retryAt>0||!draft.trim()} aria-label={t("إرسال","Send")}>{t("إرسال","Send")}</button></form>
    <Link href={owner?"/admin/ai":ar?"/assistant?lang=ar":"/assistant?lang=en"} onClick={close} className="vc-details">{owner?t("التقارير والإعدادات","Reports & settings"):t("عرض الأسعار والترشيحات المفصلة","Detailed pricing & recommendations")}</Link>
   </div>
  </section>}
  <button ref={button} type="button" className="vc-launch" aria-expanded={open} aria-controls={open?id:undefined} aria-label={t(owner?"بلبل - مدير الاستوديو":"اسأل بلبل",owner?"Bulbul Studio AI Manager":"Ask Bulbul")} onClick={toggle}><span className="vc-launch-copy"><strong>{owner?t("بلبل","Bulbul"):t("اسأل بلبل","Ask Bulbul")}</strong><small>{owner?t("مدير الاستوديو","Studio manager"):t("هنختار الأنسب ليك","Find your best fit")}</small></span><BulbulAvatar size={owner?64:98} className="vc-launch-mascot" motion="greet"/></button>
 </div>
}


