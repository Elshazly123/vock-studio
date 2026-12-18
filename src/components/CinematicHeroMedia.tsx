"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {alternateHeroFrames,isAlternateReady} from "@/lib/cinematic-motion";

type Frame={src:string;unoptimized:boolean};

export default function CinematicHeroMedia({frames,videoSrc,ar}:{frames:Frame[];videoSrc:string|null;ar:boolean}){
  const stage=useRef<HTMLDivElement>(null);
  const video=useRef<HTMLVideoElement>(null);
  const alternateLoaded=useRef(new Set<number>());
  const [allowed,setAllowed]=useState(false);
  const [inView,setInView]=useState(false);
  const [visible,setVisible]=useState(false);
  const [paused,setPaused]=useState(false);
  const [scene,setScene]=useState(0);
  const [videoReady,setVideoReady]=useState(false);
  const [videoFailed,setVideoFailed]=useState(false);
  const running=allowed&&!paused&&inView&&visible;

  useEffect(()=>{
    const preference=window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection=(navigator as Navigator&{connection?:{saveData?:boolean}}).connection;
    const motion=()=>{const permitted=!preference.matches&&!connection?.saveData;setAllowed(permitted);if(!permitted){setVideoReady(false);setScene(0);}};
    const visibility=()=>setVisible(!document.hidden);
    motion();visibility();
    preference.addEventListener("change",motion);
    document.addEventListener("visibilitychange",visibility);
    const element=stage.current;
    const observer=typeof IntersectionObserver!=="undefined"&&element?new IntersectionObserver(([entry])=>setInView(entry.isIntersecting),{threshold:0.15}):null;
    if(observer&&element)observer.observe(element);else setInView(true);
    return()=>{preference.removeEventListener("change",motion);document.removeEventListener("visibilitychange",visibility);observer?.disconnect();};
  },[]);

  // Keep the headline stable. Change the image composition very slowly, only while visible.
  useEffect(()=>{
    if(!running||frames.length<2||(videoSrc&&!videoFailed))return;
    const timer=window.setInterval(()=>{if(isAlternateReady(frames.length,alternateLoaded.current,window.matchMedia("(max-width:680px)").matches))setScene(s=>1-s);},8500);
    return()=>window.clearInterval(timer);
  },[running,frames.length,videoSrc,videoFailed]);

  useEffect(()=>{
    const el=video.current;
    if(!el)return;
    if(running)el.play().catch(error=>{if(error?.name!=="AbortError")setVideoFailed(true);});
    else el.pause();
    return()=>el.pause();
  },[running,allowed,videoSrc,videoFailed]);

  const shifted=alternateHeroFrames(frames);
  const layer=(items:Frame[],alternate=false)=>(
    <div className={"vock-film vock-cinematic-track"+(alternate?" vock-cinematic-alt":"")} style={{gridTemplateColumns:`repeat(${Math.max(1,items.length)}, minmax(0, 1fr))`}}>
      {items.map((frame,i)=><div className="relative overflow-hidden" key={i}>
        <Image src={frame.src} unoptimized={frame.unoptimized} alt="" fill sizes="(max-width:680px) 34vw, 17vw" priority={!alternate&&i===Math.min(2,items.length-1)} onLoad={alternate?()=>alternateLoaded.current.add(i):undefined} className="object-cover" />
      </div>)}
    </div>
  );
  return <>
    <div ref={stage} aria-hidden="true" className="vock-cinematic-media" data-scene={allowed?scene:0} data-running={running?"yes":"no"}>
      {layer(frames)}
      {allowed&&frames.length>1&&layer(shifted,true)}
      {allowed&&videoSrc&&!videoFailed&&<video ref={video} className={"vock-hero-video vock-cinematic-video"+(videoReady?" is-ready":"")} src={videoSrc} muted playsInline loop preload="metadata" onPlaying={()=>setVideoReady(true)} onError={()=>{setVideoReady(false);setVideoFailed(true);}}/>}
      <div className="vock-cinematic-light"/>
    </div>
    {allowed&&(frames.length>0||videoSrc)&&<button type="button" className="vock-motion-toggle" onClick={()=>setPaused(p=>!p)} aria-label={paused?(ar?"تشغيل حركة الخلفية":"Resume background motion"):(ar?"إيقاف حركة الخلفية":"Pause background motion")} title={paused?(ar?"تشغيل الحركة":"Resume motion"):(ar?"إيقاف الحركة":"Pause motion")}>
      <span aria-hidden="true" className={paused?"vock-motion-play":"vock-motion-pause"}/>
    </button>}
  </>;
}
