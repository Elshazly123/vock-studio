"use client";
import {useRef,useState} from "react";
import ContentRail from "./ContentRail";
import Image from "next/image";
import {publicCatalogUrl} from "@/lib/catalog-blob-policy";
import {t,type Locale} from "@/lib/i18n";

export default function Gallery({images,alt,locale}:{images:string[];alt:string;locale:Locale}) {
 const s=t(locale),ar=locale==="ar",count=images.length;
 const [active,setActive]=useState(0),[failed,setFailed]=useState<Set<string>>(new Set()),[open,setOpen]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const index=count?Math.min(active,count-1):0,src=images[index];
 const current=src&&!failed.has(src)?src:null;
 const unavailable=ar?"الصورة غير متاحة":"Image unavailable";
 const label=alt+" — "+s.angle_label+" "+(index+1);
 const unoptimized=(url:string)=>publicCatalogUrl(url)||/^\/catalog-media\/[a-f0-9]{64}\.jpg$/.test(url)||url.startsWith("data:");
 function move(delta:number){if(count>1)setActive((index+delta+count)%count);}
 function mark(url:string){setFailed(previous=>new Set([...previous,url]));}
 function show(){if(dialog.current&&!dialog.current.open){setOpen(true);dialog.current.showModal();}}
 function close(){setOpen(false);trigger.current?.focus();}
 return <div>
  <div className="relative aspect-[4/3] overflow-hidden rounded-sm border border-neutral-800 bg-neutral-950">
   {current?<><Image src={current} unoptimized={unoptimized(current)} alt={label} fill sizes="(max-width:1024px) 100vw,60vw" className="object-contain" priority={index===0} onError={()=>mark(current)}/>
    <button ref={trigger} type="button" aria-haspopup="dialog" className="absolute bottom-3 end-3 z-10 min-h-11 rounded border border-white/25 bg-black/80 px-3 text-sm font-semibold text-white" onClick={show}>{ar?"عرض بحجم أكبر":"Enlarge photo"}</button></>
    :<div className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-neutral-400">{count?unavailable:(ar?"لا توجد صور للسيت حاليًا":"No set photos available yet")}</div>}
   {count>1&&<div className="absolute start-3 top-3 rounded bg-black/80 px-3 py-1 text-sm text-white" aria-live="polite" dir="ltr">{index+1} / {count}</div>}
  </div>
  {count>1&&<><div className="my-2 flex items-center justify-between gap-2">
   <button className="btn-secondary min-h-11" onClick={()=>move(-1)}>{ar?"السابق":"Previous photo"}</button><button className="btn-secondary min-h-11" onClick={()=>move(1)}>{ar?"التالي":"Next photo"}</button>
  </div><ContentRail ar={ar} label={ar?"زوايا السيت":"Set photo angles"}><div className="vock-thumbnail-row">{images.map((url,i)=><button key={url+"-"+i} type="button" aria-label={alt+" — "+s.angle_label+" "+(i+1)} aria-pressed={i===index} onClick={()=>setActive(i)} className={"relative aspect-[4/3] w-24 flex-none overflow-hidden rounded-sm border sm:w-28 "+(i===index?"border-orange-500":"border-neutral-800 opacity-70 hover:opacity-100")}>
   {!failed.has(url)?<Image src={url} unoptimized={unoptimized(url)} alt="" fill sizes="(max-width:1023px) 25vw,15vw" className="object-cover" onError={()=>mark(url)}/>:<span className="absolute inset-0 grid place-items-center text-xs text-neutral-400">{i+1}</span>}
  </button>)}</div></ContentRail></>}
  <dialog ref={dialog} aria-label={ar?"صور "+alt:"Photos of "+alt} onClose={close} onKeyDown={e=>{if(count>1&&["ArrowRight","ArrowLeft"].includes(e.key)){e.preventDefault();move(e.key==="ArrowRight"?(ar?-1:1):(ar?1:-1));}}} className="portfolio-dialog rounded-xl border border-neutral-700 bg-neutral-950 p-4 text-neutral-100 backdrop:bg-black/90">
   <div className="mb-3 flex items-center justify-between gap-3"><strong className="min-w-0 break-words">{alt}</strong><form method="dialog"><button className="btn-secondary">{ar?"إغلاق":"Close"}</button></form></div>
   {open&&<><div className="relative h-[min(65dvh,640px)] w-full bg-black">{current?<Image src={current} unoptimized={unoptimized(current)} alt={label} fill sizes="(max-width:1024px) 90vw,900px" className="object-contain" onError={()=>mark(current)}/>:<p className="grid h-full place-items-center text-neutral-400">{unavailable}</p>}</div>
    {count>1&&<div className="mt-3 flex items-center justify-between"><button className="btn-secondary" onClick={()=>move(-1)}>{ar?"السابق":"Previous photo"}</button><span dir="ltr" aria-live="polite">{index+1} / {count}</span><button className="btn-secondary" onClick={()=>move(1)}>{ar?"التالي":"Next photo"}</button></div>}</>}
  </dialog>
 </div>;
}
