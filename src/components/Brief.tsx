"use client";
import {useState} from "react";
import {toWhatsappLink,hasStudioWhatsApp} from "@/lib/types";
const services=[
 {key:"reels",ar:"تصوير ريلز",en:"Reels"},{key:"podcast",ar:"تصوير بودكاست",en:"Podcast"},{key:"photography",ar:"تصوير فوتوغرافي",en:"Photography"},{key:"commercial",ar:"تصوير إعلاني",en:"Commercial"},{key:"location",ar:"تأجير لوكيشن",en:"Studio rental"},{key:"editing",ar:"مونتاج",en:"Editing"}
] as const;
export default function Brief({number,ar,initialService}:{number:string;ar:boolean;initialService?:string}){
 const [service,pick]=useState(services.find(s=>s.key===initialService)?.key??"reels");
 const [qty,count]=useState("1"),[edit,change]=useState(true),[detail,write]=useState("");
 const info=services.find(s=>s.key===service)!;
 const valid=/^[1-9][0-9]{0,2}$/.test(qty);
 const editingRelevant=!["location","editing"].includes(service);
 const unit=service==="location"?(ar?"عدد الساعات":"Hours"):ar?"عدد الأعمال":"Deliverables";
 const message=[ar?"محتاج عرض سعر من VOCK":"Please quote my project",
  (ar?info.ar:info.en)+" · "+unit+": "+qty,
  ...(editingRelevant?[edit?(ar?"مع مونتاج":"With editing"):(ar?"بدون مونتاج":"No editing")]:[]),
  detail.trim()].filter(Boolean).join("\n");
 return <section id="custom" className="my-10 scroll-mt-28 rounded-lg border border-orange-900/60 bg-[#17110e] p-5 sm:p-6"><h2 className="text-2xl font-bold">{ar?"جهّز طلب عرض سعر":"Build your brief"}</h2><p className="mt-2 text-sm text-neutral-300">{ar?"اختار التفاصيل وراجع الرسالة على واتساب قبل إرسالها.":"Choose your requirements and review the message on WhatsApp before sending."}</p>
 <div className="my-5 grid gap-4 sm:grid-cols-3">
 <label>{ar?"الخدمة":"Service"}<select className="mt-2 block w-full rounded bg-neutral-900 p-3" value={service} onChange={e=>{const next=services.find(s=>s.key===e.target.value);if(next)pick(next.key)}}>{services.map(s=><option key={s.key} value={s.key}>{ar?s.ar:s.en}</option>)}</select></label>
 <label>{unit}<input type="number" inputMode="numeric" className="mt-2 block w-full rounded bg-neutral-900 p-3" value={qty} min="1" max="999" aria-invalid={!valid} onChange={e=>count(e.target.value)}/></label>
 {editingRelevant&&<label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={edit} onChange={e=>change(e.target.checked)}/>{ar?"شامل المونتاج":"Include editing"}</label>}</div>
 <label className="block mb-2 text-sm">{ar?"تفاصيل المشروع (اختياري)":"Project details (optional)"}<textarea className="mt-2 mb-4 w-full rounded bg-neutral-900 p-3" placeholder={ar?"التاريخ، مدة التصوير، وطبيعة المشروع":"Date, shoot length and project details"} value={detail} maxLength={400} onChange={e=>write(e.target.value)}/></label>
 {valid?(hasStudioWhatsApp(number)?<a data-vock-event="quote" className="btn-primary" rel="noopener noreferrer" target="_blank" href={toWhatsappLink(number,message)}>{ar?"راجع الطلب على واتساب":"Review on WhatsApp"}</a>:<p role="status" className="text-sm text-neutral-300">{ar?"التواصل مع الاستوديو غير متاح دلوقتي.":"Studio contact is temporarily unavailable."}</p>):<p role="alert">{ar?"اكتب عدد من ١ لـ٩٩٩":"Enter 1–999"}</p>}</section>
}
