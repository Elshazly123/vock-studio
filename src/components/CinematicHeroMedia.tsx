"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { filmstripLayout, filmstripReady } from "@/lib/cinematic-motion";

type Frame={src:string;unoptimized:boolean};

export default function CinematicHeroMedia({frames,videoSrc,ar}:{frames:Frame[];videoSrc:string|null;ar:boolean}){
  const stage=useRef<HTMLDivElement>(null);
  const video=useRef<HTMLVideoElement>(null);
  const loaded=useRef(new Set<number>());
  const [allowed,setAllowed]=useState(false);
  const [inView,setInView]=useState(false);
  const [visible,setVisible]=useState(false);
  const [paused,setPaused]=useState(false);
  const [ready,setReady]=useState(false);
  const [videoReady,setVideoReady]=useState(false);
  const [videoFailed,setVideoFailed]=useState(false);
  const running=allowed&&!paused&&inView&&visible;
  const repeated=allowed&&frames.length>1;
  const layout=filmstripLayout(frames.length,repeated);

  useEffect(()=>{
    const preference=window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection=(navigator as Navigator&{connection?:{saveData?:boolean}}).connection;
    const motion=()=>{const permitted=!preference.matches&&!connection?.saveData;setAllowed(permitted);if(!permitted){setVideoReady(false);setReady(false);loaded.current.clear();}};
    const visibility=()=>setVisible(!document.hidden);
    motion();visibility();
    preference.addEventListener("change",motion);
    document.addEventListener("visibilitychange",visibility);
    const element=stage.current;
    const observer=typeof IntersectionObserver!=="undefined"&&element?new IntersectionObserver(([entry])=>setInView(entry.isIntersecting),{threshold:0.15}):null;
    if(observer&&element)observer.observe(element);else setInView(true);
    return()=>{preference.removeEventListener("change",motion);document.removeEventListener("visibilitychange",visibility);observer?.disconnect();};
  },[]);

  // The visible filmstrip moves continuously, only after both copies of every frame are available.
  // A cached image may finish before hydration; read its completed state too.
  useEffect(()=>{
    if(!repeated)return;
    const images=stage.current?.querySelectorAll<HTMLImageElement>(".vock-cinematic-frame img");
    images?.forEach((img,i)=>{if(img.complete&&img.naturalWidth>0)loaded.current.add(i);});
    if(filmstripReady(frames.length*2,loaded.current))setReady(true);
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
    <div ref={stage} aria-hidden="true" className="vock-cinematic-media" data-loop={repeated&&ready&&!videoReady?"yes":"no"} data-repeat={repeated?"yes":"no"} data-running={running?"yes":"no"} style={style}>
      <div className="vock-cinematic-film">
        {items.map((frame,i)=><div className="vock-cinematic-frame" key={i}>
          <Image src={frame.src} unoptimized={frame.unoptimized} alt="" fill sizes="(max-width:680px) 34vw, 17vw" loading={repeated&&i!==Math.min(2,frames.length-1)?"eager":undefined} priority={i===Math.min(2,frames.length-1)} onLoad={()=>{loaded.current.add(i);if(repeated&&filmstripReady(frames.length*2,loaded.current))setReady(true);}} className="object-cover" />
        </div>)}
      </div>
      {allowed&&videoSrc&&!videoFailed&&<video ref={video} className={"vock-hero-video vock-cinematic-video"+(videoReady?" is-ready":"")} src={videoSrc} muted playsInline loop preload="metadata" onPlaying={()=>setVideoReady(true)} onError={()=>{setVideoReady(false);setVideoFailed(true);}}/>}
      <div className="vock-cinematic-light"/>
    </div>
    {allowed&&(frames.length>0||videoSrc)&&<button type="button" className="vock-motion-toggle" onClick={()=>setPaused(p=>!p)} aria-label={paused?(ar?"تشغيل حركة الخلفية":"Resume background motion"):(ar?"إيقاف حركة الخلفية":"Pause background motion")} title={paused?(ar?"تشغيل الحركة":"Resume motion"):(ar?"إيقاف الحركة":"Pause motion")}>
      <span aria-hidden="true" className={paused?"vock-motion-play":"vock-motion-pause"}/>
    </button>}
  </>;
}
