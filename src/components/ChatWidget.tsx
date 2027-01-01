"use client";
import {useEffect,useRef,useState,useId,type FormEvent} from "react";
import Link from "next/link";
import BulbulAvatar from "./BulbulAvatar";
import {sendConversionEvent} from "@/lib/conversion-client";
import type {ChatMessage} from "@/lib/chat-policy";
import {compactMessage,compactVerifiedFact,explicitChatDetail} from "@/lib/bulbul-chat-presentation";
import "./chat-widget.css";
type Action={label:string;href:string;kind?:string;external?:boolean};
type Verified={label:string;value:string};
type Brief={day:string;sections:unknown[];unavailable:string[];alerts:{title:string;reason:string;href:string;action:string;severity:string}[]};
type Turn=ChatMessage&{feedback?:string;verified?:Verified[];mode?:"ai"|"local"|"unavailable"|"conversation"|"limited";actions?:Action[];error?:boolean};
export default function ChatWidget({ar,owner=false}:{ar:boolean;owner?:boolean}){
 const t=(a:string,b:string)=>ar?a:b,id=useId();
 const [open,setOpen]=useState(false),[expanded,setExpanded]=useState(false),[turns,setTurns]=useState<Turn[]>([]),[draft,setDraft]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [retryAt,setRetryAt]=useState(0),[retrySeconds,setRetrySeconds]=useState(0);
 const [brief,setBrief]=useState<Brief|null>(null);
 const root=useRef<HTMLDivElement>(null);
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
 useEffect(()=>{
  if(!open)return;
  const el=root.current,vv=window.visualViewport;
  if(!el||!vv)return;
  const sync=()=>{
   el.style.setProperty("--vc-viewport",vv.height+"px");
   const bottom=Math.max(0,window.innerHeight-vv.height-vv.offsetTop);
   el.style.setProperty("--vc-keyboard",bottom+"px");
   el.dataset.keyboard=String(bottom>100);
  };
  sync();vv.addEventListener("resize",sync);vv.addEventListener("scroll",sync);
  return ()=>{vv.removeEventListener("resize",sync);vv.removeEventListener("scroll",sync);el.style.removeProperty("--vc-viewport");el.style.removeProperty("--vc-keyboard");delete el.dataset.keyboard};
 },[open]);
 useEffect(()=>{
  const log=conversation.current;if(!open||!log)return;
  const latest=log.querySelector<HTMLElement>(".vc-msg:last-of-type");
  // Start at the answer if it is taller than the compact conversation view.
  if(!busy&&!error&&!retryAt&&latest&&latest.offsetHeight>log.clientHeight)log.scrollTop+=latest.getBoundingClientRect().top-log.getBoundingClientRect().top-8;
  else log.scrollTop=log.scrollHeight;
 },[turns,busy,error,retryAt,open]);
 const track=(event:"assistant"|"assistant_booking"|"assistant_quote")=>{if(!owner&&!new URLSearchParams(location.search).has("preview"))void sendConversionEvent(event)};
 function close(){restoreFocus.current=true;setOpen(false);setExpanded(false)}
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
   if(active.current===controller)setTurns([...next,{role:"assistant",content:j.reply,feedback:j.feedback,mode:j.mode,actions:Array.isArray(j.actions)?j.actions:[],verified:Array.isArray(j.verified)?j.verified:[]}]);
  }catch(e){
   if(active.current===controller&&!controller.signal.aborted){setTurns(turns);setDraft(value);setError(e instanceof Error?e.message:t("تعذر الرد مؤقتًا.","Temporarily unavailable."))}
  }finally{if(active.current===controller){active.current=null;setBusy(false)}}
 }
 const prompts=owner?[t("رتب أولويات النهارده","Prioritize today's work"),t("موقف التارجت الشهري إيه؟","Monthly target progress?"),t("حلل الحجوزات والتحصيل","Bookings & collections")]:[t("ساعدني أختار الباقة","Help me choose a package"),t("عايز أعرف الأسعار","I want to know prices")];
 return <div ref={root} className={"vock-chat "+(owner?"vock-chat-owner":"")} data-open={open} data-expanded={expanded} dir={ar?"rtl":"ltr"}>
  {open&&<section id={id} role="dialog" aria-modal="false" aria-label={t(owner?"بلبل - مدير الاستوديو":"بلبل - مساعد VOCK",owner?"Bulbul Studio manager":"Bulbul AI assistant")} className="vc-panel" ref={panel} tabIndex={-1} onKeyDown={e=>{if(e.key==="Escape")close()}}>
   <header className="vc-header"><BulbulAvatar size={40} className="bulbul-portrait vc-avatar" motion={busy?"thinking":turns.length?"reply":"still"}/><div className="vc-heading"><strong>{t("بلبل","Bulbul")}</strong><small>{owner?t("مدير الاستوديو · VOCK","Studio manager · VOCK"):t("مستشار التصوير","Studio sales advisor")}</small></div><button type="button" onClick={clear} className="vc-icon" aria-label={t("محادثة جديدة","New conversation")} title={t("محادثة جديدة","New conversation")}>↻</button><button type="button" className="vc-icon vc-expand" onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded} aria-label={expanded?t("تصغير المحادثة","Compact conversation"):t("توسيع المحادثة","Expand conversation")} title={expanded?t("تصغير","Compact"):t("توسيع","Expand")}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{expanded?<path d="M4 9h5V4M20 15h-5v5M9 9 3 3m12 12 6 6"/>:<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>}</svg></button><button type="button" onClick={close} className="vc-icon" aria-label={t("إغلاق المحادثة","Close conversation")}>×</button></header>
   <div ref={conversation} className="vc-conversation" role="log" aria-live="polite" aria-relevant="additions">
    {!turns.length&&<div className="vc-msg vc-assistant vc-welcome"><p>{owner?t("نبدأ بأهم قرار النهارده؟","Let's start with today's most important decision."):t("أهلًا بيك! ناوي تصوّر إيه؟","Welcome! What are you planning to shoot?")}</p></div>}
    {owner&&!turns.length&&!busy&&brief&&brief.sections.length>0&&<details className="vc-brief"><summary>{t("تنبيهات حالية","Current alerts")} ({brief.alerts.length})</summary>
     {brief.alerts.length?brief.alerts.slice(0,3).map((a,i)=><div className="vc-alert-item" key={i} data-severity={a.severity}><strong>{a.title}</strong><p>{a.reason}</p>{/^\/admin(?:[/?]|$)/.test(a.href)&&<Link href={a.href} onClick={close}>{a.action}</Link>}</div>):<p>{t("لا توجد تنبيهات في الأقسام المتاحة حاليًا.","No alerts in the currently available sections.")}</p>}
     {brief.unavailable.length>0&&<small>{t("بعض البيانات غير متاحة.","Some data is unavailable.")}</small>}
     <small>{brief.day} · {t("من بيانات الاستوديو مباشرة","Direct studio data")}</small>
    </details>}
    {!turns.length&&!busy&&<div className="vc-prompts">{prompts.map(s=><button type="button" disabled={retryAt>0} key={s} onClick={()=>void send(s)}>{s}</button>)}</div>}
    {turns.map((m,i)=>{
     const prior=turns[i-1]?.role==="user"?turns[i-1].content:"";
     const message=m.role==="assistant"?compactMessage(m.content,owner,explicitChatDetail(prior)):{lead:m.content,rest:""};
     return <div key={i} className={"vc-msg "+(m.role==="user"?"vc-user":"vc-assistant")}>
     {m.role==="assistant"&&m.mode!=="conversation"&&<span className="vc-name">{m.mode==="ai"?t("اقتراح AI","AI suggestion"):m.mode==="limited"?t("متابعة مؤقتة","Temporary guidance"):m.mode==="unavailable"?t("من البيانات · النموذج غير متاح","Local data · AI unavailable"):t("من بيانات الموقع","Studio data")}</span>}
     <p dir="auto">{message.lead}</p>
     {message.rest&&<details className="vc-more"><summary>{owner?t("باقي التحليل","More analysis"):t("عرض التفاصيل","More details")}</summary><p dir="auto">{message.rest}</p></details>}
     {m.verified?.length?<div className="vc-verified">{m.verified.map((f,n)=>{
      const fact=compactVerifiedFact(f,m.content);
      if(!fact.headline&&!fact.price&&!fact.terms.length&&!fact.details.length)return null;
      return <div key={n}>
       {(fact.headline||fact.price)&&<div className="vc-fact-main">{fact.headline&&<strong>{fact.headline}</strong>}{fact.price&&<b>{fact.price}</b>}</div>}
       {fact.terms.length>0&&<div className="vc-fact-terms">{fact.terms.map((term,j)=><span key={j}>{term}</span>)}</div>}
       {fact.details.length>0&&<details className="vc-more"><summary>{t("تفاصيل الباقة","Package details")}</summary>{fact.details.map((detail,j)=><p key={j}>{detail}</p>)}</details>}
      </div>
     })}</div>:null}
     {m.actions?.length? <div className="vc-actions">{m.actions.filter(a=>typeof a.href==="string"&&(a.external?/^https:\/\/wa\.me\/[0-9]+(?:\?.*)?$/.test(a.href):/^\/(?!\/)/.test(a.href))).map((a,n)=>a.external?<a key={n} href={a.href} target="_blank" rel="noopener noreferrer" onClick={()=>track("assistant_quote")}>{a.label}</a>:<Link key={n} href={a.href} onClick={()=>{if(a.kind==="book")track("assistant_booking");if(a.kind==="quote")track("assistant_quote");close()}}>{a.label}</Link>)}</div>:null}
     {m.feedback&&<Rating key={m.feedback} token={m.feedback} ar={ar}/>}
    </div>})}
    {busy&&<div className="vc-msg vc-assistant vc-thinking">{t("ثواني وبراجع التفاصيل…","Checking the details…")}<span className="vc-dots" aria-hidden="true"><i/><i/><i/></span></div>}
    {retryAt>0?<p role="status" className="vc-error">{t("تقدر تكمل المحادثة بعد ","You can continue in ")}{Math.floor(retrySeconds/60)}:{String(retrySeconds%60).padStart(2,"0")}{t(" دقيقة. رسالتك محفوظة، وتقدر تستخدم روابط الموقع دلوقتي."," min. Your message is preserved; the website links are still available.")}</p>:error&&<p role="alert" className="vc-error">{error}</p>}
   </div>
   <div className="vc-compose">
    <form onSubmit={(e:FormEvent)=>{e.preventDefault();void send()}}><textarea ref={input} value={draft} maxLength={600} rows={1} placeholder={t("اكتب رسالتك…","Write a message…")} aria-label={t("رسالتك","Your message")} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send()}}}/><button type="submit" disabled={busy||retryAt>0||!draft.trim()} aria-label={t("إرسال","Send")}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 11 18-8-8 18-2-8-8-2ZM11 13 21 3"/></svg></button></form>
    <div className="vc-compose-links"><details className="vc-privacy"><summary>{t("الخصوصية","Privacy")}</summary><p>{owner?t("نص المحادثة والمؤشرات المجمعة المسموح بها قد تُرسل للنموذج. لا تدخل بيانات شخصية أو أسرارًا. المحادثة لا تُحفظ داخل الموقع.","Chat text and permitted aggregate metrics may be sent to the model. No personal data or secrets. The website doesn't save chat history."):t("نص المحادثة قد يُرسل للنموذج. متشاركش بيانات شخصية أو دفع. المحادثة لا تُحفظ داخل الموقع.","Chat text may be sent to the model. Don't share personal or payment data. The website doesn't save chat history.")}</p></details>
     <Link href={owner?"/admin/ai":ar?"/assistant?lang=ar":"/assistant?lang=en"} onClick={close} className="vc-details">{owner?t("التقارير والإعدادات","Reports & settings"):t("الأسعار والباقات","Pricing & packages")}</Link>
    </div><p className="vc-privacy-note">{owner?t("النص قد يُرسل للنموذج. بدون بيانات خاصة أو أسرار.","Text may reach the model. No private data or secrets."):t("النص قد يُرسل للنموذج. بدون بيانات شخصية أو دفع.","Text may reach the model. No personal or payment data.")}</p>
   </div>
  </section>}
  <button ref={button} type="button" className="vc-launch" aria-expanded={open} aria-controls={open?id:undefined} aria-label={t(owner?"بلبل - مدير الاستوديو":"اسأل بلبل",owner?"Bulbul Studio AI Manager":"Ask Bulbul")} onClick={toggle}><BulbulAvatar size={58} className="vc-launch-mascot" motion="greet"/><span className="vc-launch-copy">{t("بلبل","Bulbul")}</span></button>
 </div>
}

function Rating({token,ar}:{token:string;ar:boolean}){
 const [state,set]=useState("idle");
 const t=(a:string,b:string)=>ar?a:b;
 async function rate(vote:string){
  set("busy");
  try{
   const r=await fetch("/api/assistant/feedback",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({token,vote})});
   set(r.ok||r.status===409?"done":r.status===403?"expired":"error");
  }catch{set("error")}
 }
 const button=(label:string,run:()=>void)=><button key={label} type="button" onClick={run} style={{background:"transparent",border:"1px solid currentColor",borderRadius:12,padding:"4px 9px",color:"inherit",fontSize:12,minHeight:30,cursor:"pointer"}}>{label}</button>;
 return <div aria-live="polite" style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap",marginTop:6,fontSize:12}}>
 {state==="done"?t("شكرًا لتقييمك","Thanks for rating"):state==="expired"?t("انتهت مهلة التقييم","Rating expired"):state==="busy"?"…":state==="reason"?<>
 {([["misread","فهم غلط","Misunderstood"],["incorrect","معلومة غلط","Incorrect"],["repeated","مكرر","Repeated"],["verbose","طويل","Too long"],["other","غير كده","Other"]] as const).map(([v,a,b])=>button(t(a,b),()=>rate(v)))}
 {button(t("رجوع","Back"),()=>set("idle"))}</>:<>
 {state==="error"&&t("تعذّر الحفظ، حاول تاني","Could not save, retry")}
 {button(t("مفيد","Helpful"),()=>rate("helpful"))}{button(t("مش مفيد","Not helpful"),()=>set("reason"))}</>}
 </div>;
}
