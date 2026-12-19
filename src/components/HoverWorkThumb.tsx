"use client";
import {useEffect,useRef,useState,type ReactNode,type CSSProperties} from "react";
import {permitsPointerMotion} from "@/lib/pointer-motion";

export default function HoverWorkThumb({previewUrl,children,className="",aspect}:{previewUrl:string|null;children:ReactNode;className?:string;aspect?:string}){
  const delay=useRef<number|null>(null);
  const limit=useRef<number|null>(null);
  const video=useRef<HTMLVideoElement>(null);
  const [active,setActive]=useState(false);
  const [ready,setReady]=useState(false);
  function clear(){
    if(delay.current!==null){window.clearTimeout(delay.current);delay.current=null;}
    if(limit.current!==null){window.clearTimeout(limit.current);limit.current=null;}
  }
  function stop(){clear();video.current?.pause();setReady(false);setActive(false);}
  useEffect(()=>{
    const hidden=()=>{if(document.hidden)stop();};
    const preference=window.matchMedia("(prefers-reduced-motion: reduce)");
    const change=()=>{if(preference.matches)stop();};
    document.addEventListener("visibilitychange",hidden);preference.addEventListener("change",change);
    return()=>{clear();document.removeEventListener("visibilitychange",hidden);preference.removeEventListener("change",change);};
  },[]);
  return <div className={"vock-work-thumb "+className} style={aspect?{"--vock-collection-aspect":aspect} as CSSProperties:undefined} onPointerEnter={event=>{
    if(!previewUrl||event.pointerType!=="mouse"||!permitsPointerMotion())return;
    delay.current=window.setTimeout(()=>{
      delay.current=null;setActive(true);
      // Includes load time: never keep an unattended preview streaming.
      limit.current=window.setTimeout(stop,6500);
    },550);
  }} onPointerLeave={stop} onPointerCancel={stop} onClickCapture={stop}>
    {children}
    {active&&previewUrl&&<video ref={video} className={"vock-hover-video"+(ready?" is-active":"")} src={previewUrl} muted playsInline autoPlay preload="none" controls={false} controlsList="nodownload noremoteplayback" disablePictureInPicture tabIndex={-1} aria-hidden="true" onContextMenu={event=>event.preventDefault()} onPlaying={()=>setReady(true)} onTimeUpdate={event=>{if(event.currentTarget.currentTime>=3.5)stop();}} onEnded={stop} onError={stop}/>}
  </div>;
}
