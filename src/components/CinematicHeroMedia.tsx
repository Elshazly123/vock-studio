"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { filmstripLayout, filmstripReady, heroMotionEnabled, type HeroMotionChoice } from "@/lib/cinematic-motion";

type Frame={src:string;unoptimized:boolean};

export default function CinematicHeroMedia({frames,videoSrc,ar,staticOnly=false}:{frames:Frame[];videoSrc:string|null;ar:boolean;staticOnly?:boolean}){
  const stage=useRef<HTMLDivElement>(null);
  const video=useRef<HTMLVideoElement>(null);
  const loaded=useRef(new Set<number>());
  const [systemAllowed,setSystemAllowed]=useState(false);
  const [choice,setChoice]=useState<HeroMotionChoice>("system");
  const [activated,setActivated]=useState(false);
  const [inView,setInView]=useState(false);
  const [visible,setVisible]=useState(false);
  const [ready,setReady]=useState(false);
  const [videoReady,setVideoReady]=useState(false);
  const [videoFailed,setVideoFailed]=useState(false);
  const enabled=!staticOnly&&heroMotionEnabled(choice,systemAllowed);
  const allowed=!staticOnly&&(enabled||activated);
  const running=enabled&&inView&&visible;
  const repeated=allowed&&frames.length>1;
  const changeMotion=()=>{
    const next=enabled?"off":"on";
    setChoice(next);
    try{localStorage.setItem("vock-hero-motion",next);}catch{/* private mode */}
  };
  const layout=filmstripLayout(frames.length,repeated);

  useEffect(()=>{
    const preference=window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection=(navigator as Navigator&{connection?:{saveData?:boolean}}).connection;
    const motion=()=>setSystemAllowed(!preference.matches&&!connection?.saveData);
    try{const saved=localStorage.getItem("vock-hero-motion");if(saved==="on"||saved==="off")setChoice(saved);}catch{/* private mode */}
    const visibility=()=>setVisible(!document.hidden);
    motion();visibility();
    preference.addEventListener("change",motion);
    document.addEventListener("visibilitychange",visibility);
    const element=stage.current;
    const observer=typeof IntersectionObserver!=="undefined"&&element?new IntersectionObserver(([entry])=>setInView(entry.isIntersecting),{threshold:0.15}):null;
    if(observer&&element)observer.observe(element);else setInView(true);
    return()=>{preference.removeEventListener("change",motion);document.removeEventListener("visibilitychange",visibility);observer?.disconnect();};
  },[]);

  useEffect(()=>{if(enabled)setActivated(true);},[enabled]);

  // The duplicate frames use the same image URLs; wait on originals, not duplicate load callbacks.
  // A cached image may finish before hydration; read its completed state too.
  useEffect(()=>{
    if(!repeated)return;
    const images=stage.current?.querySelectorAll<HTMLImageElement>(".vock-cinematic-frame img");
    images?.forEach((img,i)=>{if(img.complete&&img.naturalWidth>0)loaded.current.add(i);});
    if(filmstripReady(frames.length,loaded.current))setReady(true);
  },[repeated,frames.length]);

  useEffect(()=>{
    const el=video.current;
    if(!el)return;
    if(running)el.play().catch(error=>{if(error?.name!=="AbortError")setVideoFailed(true);});
    else el.pause();
    return()=>el.pause();
  },[running,allowed,videoSrc,videoFailed]);

  const items=repeated?[...frames,...frames]:frames;
  const style={"--vock-film-width":layout.desktopWidth,"--vock-film-compact-width":repeated?layout.compactWidth:"100%","--vock-film-columns":layout.columns,"--vock-film-compact-columns":repeated?layout.columns:layout.compactColumns,"--vock-film-duration":layout.duration} as CSSProperties;
  return <>
    <div ref={stage} aria-hidden="true" className="vock-cinematic-media" data-loop={repeated&&ready&&!videoReady?"yes":"no"} data-repeat={repeated?"yes":"no"} data-running={running?"yes":"no"} data-motion-enabled={enabled?"yes":"no"} data-media-active={allowed?"yes":"no"} style={style}>
      <div className="vock-cinematic-film">
        {items.map((frame,i)=><div className="vock-cinematic-frame" key={i}>
          <Image src={frame.src} unoptimized={frame.unoptimized} alt="" fill sizes="(max-width:680px) 34vw, 17vw" loading={repeated&&i!==Math.min(2,frames.length-1)?"eager":undefined} priority={i===Math.min(2,frames.length-1)} onLoad={()=>{loaded.current.add(i);if(repeated&&filmstripReady(frames.length,loaded.current))setReady(true);}} className="object-cover" />
        </div>)}
      </div>
      {allowed&&videoSrc&&!videoFailed&&<video ref={video} className={"vock-hero-video vock-cinematic-video"+(videoReady?" is-ready":"")} src={videoSrc} muted playsInline loop preload="metadata" onPlaying={()=>setVideoReady(true)} onError={()=>{setVideoReady(false);setVideoFailed(true);}}/>}
      <div className="vock-cinematic-light"/>
    </div>
    {!staticOnly&&(frames.length>1||videoSrc)&&<button type="button" className="vock-motion-toggle" data-motion-enabled={enabled?"yes":"no"} onClick={changeMotion} aria-label={enabled?(ar?"إيقاف حركة الخلفية":"Pause background motion"):(ar?"تشغيل حركة الخلفية":"Play background motion")} title={enabled?(ar?"إيقاف الحركة":"Pause motion"):(ar?"تشغيل الحركة":"Play motion")}>
      <span aria-hidden="true" className={enabled?"vock-motion-pause":"vock-motion-play"}/>
      <span className="vock-motion-label">{enabled?(ar?"إيقاف الحركة":"Pause motion"):(ar?"تشغيل الحركة":"Play motion")}</span>
    </button>}
  </>;
}
