"use client";
import {useRef,useState} from "react";
import PortfolioViewImage from "./PortfolioViewImage";

export default function PortfolioPhotoGallery({photos,title,ar,overlay=false}:{photos:string[];title:string;ar:boolean;overlay?:boolean}){
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const [open,setOpen]=useState(false),[index,setIndex]=useState(0);
 const count=photos.length;
 function move(delta:number){setIndex(i=>(i+delta+count)%count);}
 if(!count)return null;
 return <>
 <button ref={trigger} type="button" aria-haspopup="dialog" onClick={()=>{setIndex(0);setOpen(true);dialog.current?.showModal();}}
 className={overlay?"portfolio-play absolute bottom-4 end-4 z-10":"portfolio-play"}>
 {ar?"شاهد الصور":"View photos"} ({count})</button>
 <dialog ref={dialog} aria-label={ar?"معرض صور "+title:"Photo gallery — "+title}
 className="portfolio-dialog rounded-xl border border-neutral-700 bg-neutral-950 p-4 text-neutral-100 backdrop:bg-black/90"
 onClose={()=>{setOpen(false);trigger.current?.focus();}}
 onKeyDown={e=>{if(count>1&&["ArrowRight","ArrowLeft"].includes(e.key)){e.preventDefault();move(e.key==="ArrowRight"?(ar?-1:1):(ar?1:-1));}}}>
 <div className="mb-4 flex items-center justify-between gap-3"><strong className="min-w-0 break-words">{title}</strong><form method="dialog"><button className="btn-secondary">{ar?"إغلاق":"Close"}</button></form></div>
 {open&&<><div className="flex min-h-40 items-center justify-center bg-black">
 <PortfolioViewImage key={photos[index]} src={photos[index]} alt={title+" — "+(index+1)} className="max-h-[68dvh] w-full object-contain" decoding="async" />
 </div><div className="mt-4 flex items-center justify-between gap-3">
 <button type="button" className="btn-secondary" disabled={count<2} onClick={()=>move(-1)}>{ar?"السابق":"Previous"}</button>
 <span aria-live="polite" className="font-mono text-sm">{index+1} / {count}</span>
 <button type="button" className="btn-secondary" disabled={count<2} onClick={()=>move(1)}>{ar?"التالي":"Next"}</button>
 </div></>}
 </dialog>
 </>;
}
