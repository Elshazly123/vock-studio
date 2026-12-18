"use client";
import {useState} from "react";
import {toWhatsappLink} from "@/lib/types";
export default function Brief({number,ar}:{number:string;ar:boolean}){
 const [service,pick]=useState("Reels"),[qty,count]=useState("1"),[edit,change]=useState(true),[detail,write]=useState("");
 const message=[ar?"محتاج عرض سعر من VOCK":"Please quote my project",service+" × "+qty,edit?(ar?"مع مونتاج":"With editing"):(ar?"بدون مونتاج":"No editing"),detail].join("\n");
 return <section id="custom" className="my-10 rounded-lg border border-orange-900/60 bg-[#17110e] p-6"><h2 className="text-2xl font-bold">{ar?"جهّز طلب عرض سعر":"Build your brief"}</h2><p className="mt-2 text-sm text-neutral-300">{ar?"اختار التفاصيل وراجع الرسالة على واتساب قبل إرسالها.":"Choose your requirements and review the message on WhatsApp before sending."}</p>
 <div className="my-5 grid gap-4 sm:grid-cols-3">
 <label>{ar?"الخدمة":"Service"}<select className="mt-2 block w-full rounded bg-neutral-900 p-3" value={service} onChange={e=>pick(e.target.value)}>{["Reels","Podcast","Photography","Commercial","Editing"].map(s=><option key={s}>{s}</option>)}</select></label>
 <label>{ar?"عدد الأعمال":"Deliverables"}<input type="number" className="mt-2 block w-full rounded bg-neutral-900 p-3" value={qty} min="1" max="999" onChange={e=>count(e.target.value)}/></label>
 <label className="flex items-center gap-3"><input type="checkbox" checked={edit} onChange={e=>change(e.target.checked)}/>{ar?"شامل المونتاج":"Include editing"}</label></div>
 <textarea className="mb-4 w-full rounded bg-neutral-900 p-3" placeholder={ar?"التاريخ، مدة التصوير، وطبيعة المشروع":"Date, shoot length and project details"} value={detail} maxLength={400} onChange={e=>write(e.target.value)}/>
 {(/^[1-9][0-9]{0,2}$/).test(qty)?<a className="btn-primary" rel="noreferrer" target="_blank" href={toWhatsappLink(number,message)}>{ar?"راجع الطلب على واتساب":"Review on WhatsApp"}</a>:<p role="alert">{ar?"اكتب عدد من ١ لـ٩٩٩":"Enter 1–999"}</p>}</section>
}