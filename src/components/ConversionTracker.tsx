"use client";
import {useEffect,useState} from "react";
import {usePathname} from "next/navigation";
import Link from "next/link";

import {conversionEvent} from "@/lib/conversion-policy";
import {analyticsChoice,chooseAnalytics,sendConversionEvent,CONVERSION_PREF_EVENT} from "@/lib/conversion-client";
import {localizedPublicPath} from "@/lib/public-language";
import type {Locale} from "@/lib/i18n";
export default function ConversionTracker({locale}:{locale:Locale}){
 const path=usePathname(),ar=locale==="ar";
 const [choice,setChoice]=useState<string|null|undefined>(undefined);
 useEffect(()=>{const update=()=>setChoice(analyticsChoice());update();window.addEventListener(CONVERSION_PREF_EVENT,update);window.addEventListener("storage",update);return()=>{window.removeEventListener(CONVERSION_PREF_EVENT,update);window.removeEventListener("storage",update)}},[]);
 useEffect(()=>{
  const event=conversionEvent(path);if(choice!=="yes"||!event||new URLSearchParams(location.search).get("preview")==="1"||document.querySelector("[data-vock-no-analytics]"))return;
  // Independent, deduplicated first-party HTTP requests, never queued behind a booking.
  void sendConversionEvent(event);
 },[choice,path]);
 useEffect(()=>{
  if(choice!=="yes"||!conversionEvent(path)||new URLSearchParams(location.search).get("preview")==="1"||document.querySelector("[data-vock-no-analytics]"))return;
  function click(e:MouseEvent){
   if(!(e.target instanceof Element))return;
   const el=e.target.closest("button,a");if(!el)return;
   const marker=el.getAttribute("data-vock-event");
   if(marker==="package"||marker==="video"||marker==="quote")void sendConversionEvent(marker);
   const href=el.getAttribute("href");
   if(href){try{const url=new URL(href,location.origin);if(url.protocol==="https:"&&(url.hostname==="wa.me"||url.hostname==="api.whatsapp.com"))void sendConversionEvent("whatsapp");}catch{}}
  }
  document.addEventListener("click",click,true);return()=>document.removeEventListener("click",click,true);
 },[path,choice]);
 if(choice!==null||!conversionEvent(path))return null;
 return <aside aria-label={ar?"تفضيلات التحليلات":"Analytics preferences"} className="analytics-prompt fixed bottom-3 start-3 end-3 z-40 max-w-md rounded-lg border border-neutral-700 bg-neutral-950 p-4 text-sm text-neutral-200 shadow-xl sm:end-auto">
  <p>{ar?"تسمح لنا بقياس الزيارات والحجوزات لتحسين الموقع؟ اختياري، بدون أدوات إعلانات خارجية.":"Allow optional visit and booking measurement to improve our website? No external advertising trackers."}</p>
  <div className="mt-3 flex flex-wrap items-center gap-2">
   <button type="button" className="btn-primary !px-3 !py-2" onClick={()=>chooseAnalytics(true)}>{ar?"السماح بالتحليلات":"Allow analytics"}</button>
   <button type="button" className="btn-secondary !px-3 !py-2" onClick={()=>chooseAnalytics(false)}>{ar?"رفض":"Decline"}</button>
   <Link href={localizedPublicPath("/policy",locale)} className="text-xs text-neutral-400 underline">{ar?"الخصوصية":"Privacy"}</Link>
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
