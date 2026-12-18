"use client";
import {useEffect,useState} from "react";
import {usePathname} from "next/navigation";
import Link from "next/link";

import {conversionEvent} from "@/lib/conversion-policy";
import {analyticsChoice,chooseAnalytics,activeAnalyticsVisit,markConversionEvent,CONVERSION_PREF_EVENT} from "@/lib/conversion-client";
import type {Locale} from "@/lib/i18n";
export default function ConversionTracker({locale}:{locale:Locale}){
 const path=usePathname(),ar=locale==="ar";
 const [choice,setChoice]=useState<string|null|undefined>(undefined);
 useEffect(()=>{const update=()=>setChoice(analyticsChoice());update();window.addEventListener(CONVERSION_PREF_EVENT,update);return()=>window.removeEventListener(CONVERSION_PREF_EVENT,update)},[]);
 useEffect(()=>{
  const event=conversionEvent(path);if(choice!=="yes"||!event)return;
  const visit=activeAnalyticsVisit();if(!visit||visit.seen.includes(event))return;
  // Independent HTTP request: do not queue analytics with booking server actions.
  void fetch("/api/conversions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:visit.id,source:visit.source,event}),credentials:"same-origin",cache:"no-store"}).then(async r=>{if(r.ok&&(await r.json()).ok)markConversionEvent(visit.id,event)}).catch(()=>{});
 },[choice,path]);
 useEffect(()=>{
  if(choice!=="yes"||!conversionEvent(path))return;
  function send(event:string){
   const visit=activeAnalyticsVisit();if(!visit||analyticsChoice()!=="yes")return;
   void fetch("/api/conversions",{method:"POST",credentials:"same-origin",keepalive:true,headers:{"Content-Type":"application/json"},body:JSON.stringify({id:visit.id,source:visit.source,event})}).catch(()=>{});
  }
  if(path.includes("/services/"))send("service");
  function click(e:MouseEvent){
   if(!(e.target instanceof Element))return;
   const el=e.target.closest("button,a");
   if(el?.getAttribute("href")?.startsWith("https://wa.me/"))send("whatsapp");
   if(el?.getAttribute("data-vock-event")==="package")send("package");
   if(/شغّل الفيديو|Play video|Watch film|شوف الفيديو/i.test(el?.getAttribute("aria-label")||el?.textContent||""))send("video");
  }
  document.addEventListener("click",click,true);return()=>document.removeEventListener("click",click,true);
 },[path,choice]);
 if(choice!==null||!conversionEvent(path))return null;
 return <aside aria-label={ar?"تفضيلات التحليلات":"Analytics preferences"} className="analytics-prompt fixed bottom-3 start-3 end-3 z-40 max-w-md rounded-lg border border-neutral-700 bg-neutral-950 p-4 text-sm text-neutral-200 shadow-xl sm:end-auto">
  <p>{ar?"تسمح لنا بقياس الزيارات والحجوزات لتحسين الموقع؟ اختياري، بدون أدوات إعلانات خارجية.":"Allow optional visit and booking measurement to improve our website? No external advertising trackers."}</p>
  <div className="mt-3 flex flex-wrap items-center gap-2">
   <button type="button" className="btn-primary !px-3 !py-2" onClick={()=>chooseAnalytics(true)}>{ar?"السماح بالتحليلات":"Allow analytics"}</button>
   <button type="button" className="btn-secondary !px-3 !py-2" onClick={()=>chooseAnalytics(false)}>{ar?"رفض":"Decline"}</button>
   <Link href="/policy" className="text-xs text-neutral-400 underline">{ar?"الخصوصية":"Privacy"}</Link>
  </div>
 </aside>;
}
export function ConversionPreferences({locale}:{locale:Locale}){
 const ar=locale==="ar",[choice,setChoice]=useState<string|null>(null);
 useEffect(()=>{const update=()=>setChoice(analyticsChoice());update();window.addEventListener(CONVERSION_PREF_EVENT,update);return()=>window.removeEventListener(CONVERSION_PREF_EVENT,update)},[]);
 return <div className="mt-3 flex flex-wrap items-center gap-2">
 <span className="text-xs text-neutral-400">{choice==="yes"?(ar?"مفعّل":"Enabled"):(ar?"غير مفعّل":"Disabled")}</span>
 <button type="button" className="btn-secondary !px-3 !py-2" onClick={()=>chooseAnalytics(true)}>{ar?"السماح بالتحليلات":"Allow analytics"}</button>
 <button type="button" className="btn-secondary !px-3 !py-2" onClick={()=>chooseAnalytics(false)}>{ar?"إيقاف التحليلات":"Disable analytics"}</button>
 </div>;
}
