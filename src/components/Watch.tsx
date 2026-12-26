"use client";
import {useRef} from "react";
export default function Watch({url,ar}:{url:string;ar:boolean}){
 const ref=useRef<HTMLDialogElement>(null);
 if(/^https:\/\/(www\.)?(facebook\.com|instagram\.com|youtube\.com|youtu\.be)\//i.test(url))return <a data-vock-event="video" href={url} className="btn-secondary" rel="noopener noreferrer" target="_blank">{ar?"شاهد الفيديو":"Watch film"}</a>;
 return <><button data-vock-event="video" className="btn-secondary" onClick={()=>{ref.current?.showModal();const video=ref.current?.querySelector("video");if(video)void video.play().catch(()=>{})}}>{ar?"▶ شوف الفيديو":"▶ Watch film"}</button>
 <dialog ref={ref} onClose={()=>ref.current?.querySelector("video")?.pause()} className="m-auto w-[90vw] max-w-4xl rounded-lg bg-neutral-950 p-3 text-white backdrop:bg-black/90"><button className="mb-3 p-2" onClick={()=>ref.current?.close()}>{ar?"إغلاق ×":"Close ×"}</button><video className="max-h-[72vh] w-full" src={url} playsInline preload="none" controls/></dialog></>
}