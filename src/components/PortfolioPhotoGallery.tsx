"use client";
import {useRef,useState} from "react";
import PortfolioViewImage from "./PortfolioViewImage";

export default function PortfolioPhotoGallery({photos,title,ar,overlay=false,compact=false}:{photos:string[];title:string;ar:boolean;overlay?:boolean;compact?:boolean}){
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const [open,setOpen]=useState(false),[index,setIndex]=useState(0);
 const count=photos.length;
 function move(delta:number){setIndex(i=>(i+delta+count)%count);}
 if(!count)return null;
 return <>
 <button ref={trigger} type="button" aria-haspopup="dialog" aria-label={(ar?"شاهد الصور":"View photos")+" ("+count+")"} onClick={()=>{setIndex(0);setOpen(true);dialog.current?.showModal();}}
 className={overlay?`portfolio-play absolute bottom-4 end-4 z-10 ${compact?"portfolio-compact-open":""}`:"portfolio-play"}>
 {compact&&<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3" y="3" width="16" height="16" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m3 15 5-4 4 4 3-3 4 4M22 7v13a2 2 0 0 1-2 2H7"/></svg>}
 <span className={compact?"sr-only":undefined}>{ar?"شاهد الصور":"View photos"} ({count})</span></button>
 <dialog ref={dialog} aria-label={ar?"معرض صور "+title:"Photo gallery — "+title}
 className="portfolio-dialog rounded-xl border border-neutral-700 bg-neutral-950 p-4 text-neutral-100 backdrop:bg-black/90"
 onClose={()=>{setOpen(false);trigger.current?.focus();}}
 onKeyDown={e=>{if(count>1&&["ArrowRight","ArrowLeft"].includes(e.key)){e.preventDefault();move(e.key==="ArrowRight"?(ar?-1:1):(ar?1:-1));}}}>
 <div className="mb-4 flex items-center justify-between gap-3"><strong className="min-w-0 break-words">{title}</strong><form method="dialog"><button className="btn-secondary">{ar?"إغلاق":"Close"}</button></form></div>
 {open&&<><div className="flex min-h-40 items-center justify-center bg-black">
 <PortfolioViewImage key={photos[index]} src={photos[index]} alt={title+" — "+(index+1)} className="max-h-[68dvh] w-full object-contain" decoding="async" fallback={<p role="status" className="p-8 text-sm text-neutral-300">{ar?"تعذر تحميل الصورة.":"This photo could not be loaded."}</p>} />
 </div><div className="mt-4 flex items-center justify-between gap-3">
 <button type="button" className="btn-secondary" disabled={count<2} onClick={()=>move(-1)}>{ar?"السابق":"Previous"}</button>
 <span aria-live="polite" className="font-mono text-sm">{index+1} / {count}</span>
 <button type="button" className="btn-secondary" disabled={count<2} onClick={()=>move(1)}>{ar?"التالي":"Next"}</button>
 </div></>}
 </dialog>
 </>;
}
