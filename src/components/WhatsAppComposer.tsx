"use client";
import {useState} from "react";
import type {Draft} from "@/lib/whatsapp-draft";
import {sendWhatsApp,suppressWhatsApp} from "@/lib/whatsapp-actions";
export default function WhatsAppComposer({draft,mode,testRecipient,testBody,owner}:{draft:Draft|null;mode:"off"|"test"|"live"|"production_test";testRecipient:string|null;testBody:string;owner:boolean}){
 const test=(mode==="test"||mode==="production_test")&&owner&&!draft;
 const [phone,setPhone]=useState(draft?.recipient??(test?testRecipient??"":"")), [consent,setConsent]=useState(false),[source,setSource]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[opt,setOpt]=useState(""),[optBusy,setOptBusy]=useState(false),[optMsg,setOptMsg]=useState("");
 const enabled=!!(mode==="live"&&draft||test);
 return <>
 {(draft||test)&&<section className="va-panel mb-5">
 <div className="va-section-head"><h2>{test?mode==="production_test"?"اختبار فعلي واحد — فاتورة تجريبية":"إرسال رسالة اختبار":draft?.label}</h2><span className="va-muted">{draft?.name}</span></div>
 <div className="space-y-3 max-w-2xl">
 <label className="block">رقم المستلم<input className="mt-1 w-full rounded border border-neutral-700 bg-neutral-900 p-3" dir="ltr" value={phone} onChange={e=>setPhone(e.target.value)} readOnly={test||draft?.kind!=="quotation"} placeholder="01xxxxxxxxx" maxLength={25}/></label>
 <div className="rounded-lg border border-neutral-700 p-4 bg-neutral-900 whitespace-pre-line" dir="auto">{test?testBody:draft?.body}</div>
 {draft?.kind==="quotation"&&<p className="va-muted">تأكد أن الرقم يخص نفس طالب عرض السعر. الرابط خاص بالعميل.</p>}
 {!test&&<label className="block">مصدر موافقة العميل<select className="mt-1 w-full rounded border border-neutral-700 bg-neutral-900 p-3" value={source} onChange={e=>{setSource(e.target.value);setConsent(false)}}><option value="">اختر المصدر</option><option value="customer_chat">موافقة العميل في المحادثة</option><option value="booking_consent">موافقة واضحة أثناء الحجز</option><option value="recorded_permission">موافقة موثقة من العميل</option></select></label>}
 <label className="flex gap-2 items-center"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{test?mode==="production_test"?"أوافق على إرسال محاولة اختبار واحدة مدفوعة للرقم المحدد، ولا توجد فاتورة حقيقية.":"أوافق على إرسال رسالة اختبار للرقم المحدد فقط.":"راجعت الرقم والنص، والعميل وافق على استقبال هذه الرسالة عبر واتساب."}</label>
 <button className="va-primary disabled:opacity-50" disabled={!enabled||busy||!phone||!consent||(!test&&!source)} onClick={async()=>{setBusy(true);setMessage("");try{const r=await sendWhatsApp({kind:test?"test":draft!.kind,id:draft?.id??"",recipient:phone,body:test?testBody:draft?.body??"",revision:draft?.revision??"",consent,consentSource:test?"test_owner":source});setMessage(r.message);if(r.ok)setConsent(false);}catch{setMessage("تعذر إكمال الطلب. راجع سجل الإرسال قبل المحاولة مرة أخرى.");}finally{setBusy(false);}}}>{busy?"جارٍ الإرسال...":"إرسال مباشر عبر واتساب"}</button>
 {!enabled&&<p className="va-muted">الإرسال متوقف إلى حين التفعيل والتحقق.</p>}{message&&<p role="status">{message}</p>}</div></section>}
 <section className="va-panel mb-5"><div className="va-section-head"><h2>إيقاف رسائل لرقم</h2></div><p className="va-muted mb-3">سجّل هنا أي عميل يطلب إيقاف رسائل الواتساب.</p><div className="flex flex-wrap gap-2"><input className="rounded border border-neutral-700 bg-neutral-900 p-2" dir="ltr" value={opt} maxLength={25} onChange={e=>setOpt(e.target.value)} placeholder="01xxxxxxxxx"/><button className="va-link-button" disabled={optBusy||!opt} onClick={async()=>{setOptBusy(true);try{setOptMsg((await suppressWhatsApp(opt)).message);}catch{setOptMsg("تعذر تسجيل الطلب.");}finally{setOptBusy(false)}}}>إيقاف الرسائل</button></div>{optMsg&&<p role="status">{optMsg}</p>}</section>
 </>;
}
