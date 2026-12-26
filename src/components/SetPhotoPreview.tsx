"use client";
import Image from "next/image";
import {useEffect,useRef,useState} from "react";
import {permitsPointerMotion} from "@/lib/pointer-motion";

type Photo={src:string;unoptimized:boolean};
const sizes="(max-width:639px) 70vw, (max-width:1023px) 40vw, 28vw";

export default function SetPhotoPreview({primary,secondary,alt,ar}:{primary:Photo|null;secondary:Photo|null;alt:string;ar:boolean}){
  const timer=useRef<number|null>(null);
  const [hover,setHover]=useState(false);
  const [requested,setRequested]=useState(false);
  const [ready,setReady]=useState(false);
  const [failed,setFailed]=useState<string[]>([]);
  const cover=primary&&!failed.includes(primary.src)?primary:secondary&&!failed.includes(secondary.src)?secondary:null;
  function leave(){if(timer.current!==null){window.clearTimeout(timer.current);timer.current=null;}setHover(false);}
  useEffect(()=>()=>{if(timer.current!==null)window.clearTimeout(timer.current);},[]);
  return <div className="vock-set-photo" onPointerEnter={event=>{
    if(!secondary||event.pointerType!=="mouse"||!permitsPointerMotion())return;
    timer.current=window.setTimeout(()=>{timer.current=null;setRequested(true);setHover(true);},260);
  }} onPointerLeave={leave} onPointerCancel={leave}>
    {cover?<Image key={cover.src} src={cover.src} unoptimized={cover.unoptimized} alt={alt} fill sizes={sizes} className="object-cover vock-primary-photo" onError={()=>setFailed(prev=>[...prev,cover.src])} />:<span className="vock-set-no-image">{ar?"الصورة غير متاحة":"Image unavailable"}</span>}
    {secondary&&cover?.src!==secondary.src&&!failed.includes(secondary.src)&&requested&&<Image src={secondary.src} unoptimized={secondary.unoptimized} alt="" aria-hidden="true" fill sizes={sizes} className={"object-cover vock-secondary-photo"+(hover&&ready?" is-active":"")} onLoad={()=>setReady(true)} onError={()=>{setReady(false);setFailed(prev=>[...prev,secondary.src]);}} />}
  </div>;
}
