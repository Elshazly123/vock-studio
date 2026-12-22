"use client";

import Image from "next/image";
import Link from "next/link";
import {useEffect, useRef, useState,type CSSProperties} from "react";
import {gsap} from "gsap";
import {HERO_LAB_MODES,type HeroLabMode} from "@/lib/hero-lab";
import {depthPanel,depthPanelCount} from "@/lib/hero-depth";
import {heroPlaybackEnabled,heroImagesReady} from "@/lib/hero-motion-runtime";
import {DEFAULT_HERO_MOTION,type HeroMotionSettings} from "@/lib/hero-motion-settings";
import {NewYearAtmosphere,NewYearEyebrow} from "./NewYearSeason";
import {seasonHeroAttributes,type SeasonalCampaign} from "@/lib/seasonal-campaign";

type Frame={src:string;unoptimized:boolean};
type Props={frames:Frame[];ar:boolean;title1:string;title2:string;eyebrow:string;description:string;cta:string;config?:HeroMotionSettings;showModes?:boolean;adminPreview?:boolean;allowPreviewMotion?:boolean;campaign?:SeasonalCampaign|null;seasonEditor?:boolean;seasonPreviewMotion?:boolean};

const labels={
 depth:{en:"Depth gallery",ar:"معرض المنظور"},
 cinematic:{en:"Cinematic reveal",ar:"كشف سينمائي"},
 layers:{en:"Living collage",ar:"كولاج حي"},
 editorial:{en:"Editorial studio",ar:"عرض تحريري"},
};

export default function HeroMotionLab({frames,ar,title1,title2,eyebrow,description,cta,config=DEFAULT_HERO_MOTION,showModes=false,adminPreview=false,allowPreviewMotion=false,campaign=null,seasonEditor=false,seasonPreviewMotion=false}:Props){
 const stage=useRef<HTMLDivElement>(null);
 const timeline=useRef<gsap.core.Timeline|null>(null);
 const syncDepth=useRef<()=>void>(()=>{});
 const [mode,setMode]=useState<HeroLabMode>(config.mode);
 const publicHero=(!adminPreview||seasonEditor)&&!showModes;
 const seasonal=publicHero?campaign:null;
 const actionsBelow=publicHero&&mode==="depth";
 const drag=useRef<{x:number;offset:number;id:number}|null>(null);
 const offset=useRef(0);
 const repaint=useRef<()=>void>(()=>{});
 const [systemAllowed,setSystemAllowed]=useState(false);
 const [previewOverride,setPreviewOverride]=useState(false);
 const [motionPreference,setMotionPreference]=useState("checking");
 const [choice,setChoice]=useState<"system"|"on"|"off">("system");
 const [visible,setVisible]=useState(false);
 const [inView,setInView]=useState(false);
 const [loaded,setLoaded]=useState<Set<string>>(new Set());
 const [failed,setFailed]=useState<Set<string>>(new Set());
 const enabled=heroPlaybackEnabled(choice,systemAllowed,config.autoplay,previewOverride);
 const usable=frames.filter(frame=>!failed.has(frame.src));
 const shots=usable.slice(0,mode==="depth"?7:mode==="layers"?4:3);
 const depthCount=depthPanelCount(shots.length);
 const inset=usable[Math.min(3,usable.length-1)];
 const ready=heroImagesReady(mode,shots.length,shots.filter(frame=>loaded.has(frame.src)).length,mode!=="editorial"||!inset||loaded.has(inset.src));
 const fallback=mode==="depth"?shots.find(frame=>loaded.has(frame.src)):undefined;
 const signature=shots.map(frame=>frame.src).join("|");
 const running=enabled&&visible&&inView&&ready;
 const runningRef=useRef(running);runningRef.current=running;
 const background=config.background??DEFAULT_HERO_MOTION.background;
 const backgroundIntensity=config.backgroundIntensity??DEFAULT_HERO_MOTION.backgroundIntensity;
 const backgroundMotion=config.backgroundMotion??DEFAULT_HERO_MOTION.backgroundMotion;

 useEffect(()=>{
   const preference=window.matchMedia("(prefers-reduced-motion: reduce)");
   const connection=(navigator as Navigator&{connection?:{saveData?:boolean}}).connection;
   const force=allowPreviewMotion&&new URLSearchParams(window.location.search).get("motion")==="on";
   setPreviewOverride(force);
   // Playing already loaded images does not fetch additional media. Respect the explicit
   // reduced-motion preference, but data saving by itself must not freeze the gallery.
   const motion=()=>{setSystemAllowed(!preference.matches);setMotionPreference(force?"preview-override":preference.matches?"reduced-motion":connection?.saveData?"save-data":"normal")};
   const hero=stage.current?.closest("section");
   const refresh=()=>{
     setVisible(!document.hidden);
     if(hero){const bounds=hero.getBoundingClientRect();setInView(bounds.height>0&&bounds.bottom>0&&bounds.top<window.innerHeight);}else setInView(true);
   };
   motion();refresh();
   if(typeof preference.addEventListener==="function")preference.addEventListener("change",motion);
   else preference.addListener?.(motion);
   document.addEventListener("visibilitychange",refresh);
   window.addEventListener("pageshow",refresh);
   window.addEventListener("focus",refresh);
   window.addEventListener("scroll",refresh,{passive:true});
   window.addEventListener("resize",refresh);
   // Measure the visible page rather than trusting a potentially stale observer entry
   // after history restoration, browser tab switches, or viewport resizing.
   const observer=hero&&typeof IntersectionObserver!=="undefined"?new IntersectionObserver(refresh,{threshold:0}):null;
   if(hero&&observer)observer.observe(hero);
   return()=>{
     if(typeof preference.removeEventListener==="function")preference.removeEventListener("change",motion);
     else preference.removeListener?.(motion);
     document.removeEventListener("visibilitychange",refresh);
     window.removeEventListener("pageshow",refresh);window.removeEventListener("focus",refresh);
     window.removeEventListener("scroll",refresh);window.removeEventListener("resize",refresh);
     observer?.disconnect();
   };
 },[allowPreviewMotion]);

 // The perspective gallery uses its own browser animation clock, independently of GSAP.
 // Render once even before images finish, and resume without a jump after visibility changes.
 useEffect(()=>{
   if(mode!=="depth"||!stage.current)return;
   const el=stage.current;
   const panels=Array.from(el.querySelectorAll<HTMLElement>("[data-depth-panel]"));
   if(!panels.length)return;
   let w=el.clientWidth,h=el.clientHeight,phase=0,last=0,frameId=0;
   const paint=()=>{
     if(!w||!h)return;
     for(let i=0;i<panels.length;i++){
       const panel=panels[i],shape=depthPanel(i,phase+offset.current,panels.length,w,h,config.depth);
       const visibility=shape.visible?"visible":"hidden";
       if(panel.style.visibility!==visibility)panel.style.visibility=visibility;
       if(shape.visible)panel.style.transform=shape.matrix;
     }
   };
   const tick=(timestamp:number)=>{
     frameId=0;
     if(!runningRef.current||drag.current){last=0;el.dataset.motionActive="no";return}
     if(last)phase=(phase+Math.min(64,Math.max(0,timestamp-last))*config.speed/1050)%panels.length;
     last=timestamp;paint();el.dataset.motionActive="yes";
     frameId=requestAnimationFrame(tick);
   };
   const sync=()=>{
     if(runningRef.current&&!drag.current){if(!frameId){last=0;frameId=requestAnimationFrame(tick)}}
     else {if(frameId)cancelAnimationFrame(frameId);frameId=0;last=0;el.dataset.motionActive="no";}
   };
   const size=()=>{w=el.clientWidth;h=el.clientHeight;paint()};
   repaint.current=paint;syncDepth.current=sync;paint();sync();
   // A stopped RAF must be restarted even if visibility and React updates arrive in
   // a different order. No motion frames are scheduled while playback is disabled.
   const watchdog=window.setInterval(sync,250);
   const resize=typeof ResizeObserver!=="undefined"?new ResizeObserver(size):null;
   resize?.observe(el);window.addEventListener("resize",size);
   return()=>{window.clearInterval(watchdog);if(frameId)cancelAnimationFrame(frameId);resize?.disconnect();window.removeEventListener("resize",size);repaint.current=()=>{};syncDepth.current=()=>{}};
 },[mode,signature,config.speed,config.depth]);

 // A cached Next.js image can finish loading before the component's callback registers.
 // Recover readiness from completed DOM images instead of waiting for a callback that may never fire.
 useEffect(()=>{
   const el=stage.current;if(!el)return;
   const images=Array.from(el.querySelectorAll<HTMLImageElement>("img[data-motion-index]"));
   const scan=()=>{
     const complete=images.flatMap(img=>{const index=Number(img.getAttribute("data-motion-index"));return img.complete&&img.naturalWidth>0&&usable[index]?[usable[index].src]:[]});
     if(complete.length)setLoaded(previous=>{const next=new Set(previous);complete.forEach(src=>next.add(src));return next.size===previous.size?previous:next});
   };
   scan();images.forEach(img=>img.addEventListener("load",scan));
   return()=>images.forEach(img=>img.removeEventListener("load",scan));
 },[mode,signature,inset?.src]);

 useEffect(()=>{
   if(!stage.current||!ready||mode==="depth")return;
   const el=stage.current;
   const ctx=gsap.context(()=>{
     const tl=gsap.timeline({paused:true,repeat:-1});
     timeline.current=tl;
     if(mode==="layers"){
       const panels=gsap.utils.toArray<HTMLElement>("[data-lab-tile]",el);
       const pictures=panels.map(panel=>panel.querySelector("img")).filter(Boolean);
       gsap.set(panels,{yPercent:0,rotation:0});
       gsap.set(pictures,{scale:1.08,xPercent:0});
       tl.to(panels,{yPercent:(i)=>i%2===0?-10:10,rotation:(i)=>i%2===0?-.9:.9,duration:3.25,stagger:.08,ease:"sine.inOut"},0);
       tl.to(pictures,{scale:1.22,xPercent:(i)=>i%2===0?3:-3,duration:3.25,ease:"sine.inOut"},0);
       tl.yoyo(true);
     }else {
       const scenes=gsap.utils.toArray<HTMLElement>("[data-lab-scene]",el);
       gsap.set(scenes,{autoAlpha:0,zIndex:0,clipPath:"inset(0 0 0 0)",xPercent:0});
       gsap.set(scenes[0],{autoAlpha:1,zIndex:1});
       if(mode==="cinematic"){
         const pics=scenes.map(scene=>scene.querySelector("img")).filter(Boolean);
         gsap.set(pics,{scale:1.035,xPercent:0});
         for(let i=0;i<scenes.length;i++){
           const current=scenes[i],next=scenes[(i+1)%scenes.length],start=i*4;
           const img=current.querySelector("img"),nextImg=next.querySelector("img");
           tl.to(img,{scale:1.15,xPercent:i%2?2:-2,duration:3.65,ease:"sine.inOut"},start);
           tl.set(nextImg,{scale:1.035,xPercent:0},start+1.9);
           tl.set(next,{autoAlpha:1,zIndex:2,clipPath:"inset(0 0 0 100%)"},start+1.9);
           tl.to(next,{clipPath:"inset(0 0 0 0)",duration:1.45,ease:"power3.inOut"},start+1.9);
           tl.set(current,{autoAlpha:0,zIndex:0},start+3.36);
           tl.set(next,{zIndex:1},start+3.36);
         }
       }else {
         const insetCard=el.querySelector(".vock-lab-inset");
         for(let i=0;i<scenes.length;i++){
           const current=scenes[i],next=scenes[(i+1)%scenes.length],start=i*3.5;
           tl.set(next,{autoAlpha:1,zIndex:2,xPercent:103},start+.9);
           tl.to(next,{xPercent:0,duration:1.45,ease:"power3.inOut"},start+.9);
           tl.to(current,{xPercent:-14,duration:1.45,ease:"power2.inOut"},start+.9);
           tl.set(current,{autoAlpha:0,zIndex:0,xPercent:0},start+2.36);
           tl.set(next,{zIndex:1},start+2.36);
           if(insetCard){
             tl.to(insetCard,{yPercent:-10,duration:1.75,ease:"sine.inOut"},start);
             tl.to(insetCard,{yPercent:0,duration:1.75,ease:"sine.inOut"},start+1.75);
           }
         }
       }
     }
     tl.timeScale(config.speed);
     if(runningRef.current)tl.play();
   },el);
   return()=>{timeline.current?.kill();timeline.current=null;ctx.revert()};
 },[mode,ready,signature,config.speed,config.depth,publicHero]);

 useEffect(()=>{
   if(mode==="depth"){syncDepth.current();return;}
   if(running&&!drag.current)timeline.current?.play();
   else timeline.current?.pause();
 },[running,mode,ready]);

 // Release a drag even if a mouse-up lands outside the gallery or the window loses focus.
 useEffect(()=>{
   function release(){if(!drag.current)return;drag.current=null;syncDepth.current();if(runningRef.current)timeline.current?.play()}
   function finish(e:PointerEvent){if(drag.current?.id===e.pointerId)release()}
   window.addEventListener("pointerup",finish);window.addEventListener("pointercancel",finish);window.addEventListener("blur",release);
   return()=>{window.removeEventListener("pointerup",finish);window.removeEventListener("pointercancel",finish);window.removeEventListener("blur",release)};
 },[]);

 const onLoaded=(src:string)=>setLoaded(prev=>prev.has(src)?prev:new Set([...prev,src]));
 const onFailed=(src:string)=>setFailed(prev=>prev.has(src)?prev:new Set([...prev,src]));
 const photo=(frame:Frame,index:number,small=false,concealed=false)=><Image src={frame.src} unoptimized={frame.unoptimized} alt="" data-motion-index={usable.findIndex(item=>item.src===frame.src)} fill sizes={mode==="depth"?"(max-width:680px) 45vw, 25vw":small?"(max-width:680px) 35vw, 25vw":mode==="layers"?"(max-width:680px) 45vw, 30vw":mode==="editorial"?"(max-width:680px) 100vw, 60vw":"100vw"} priority={index===0&&!small&&!adminPreview} loading={index===0&&!small&&!adminPreview?undefined:"eager"} onLoad={()=>onLoaded(frame.src)} onError={()=>onFailed(frame.src)} style={concealed?{visibility:"hidden"}:undefined} className="vock-lab-image"/>;
 const select=(next:HeroLabMode)=>{setMode(next);offset.current=0;setChoice("on")};

 return <div className="vock-hero-lab" data-lab-mode={mode} data-public-hero={publicHero?"yes":"no"}>
   <section className="vock-hero vock-lab-hero" {...seasonHeroAttributes(seasonal,seasonPreviewMotion)} data-mode={mode} data-background={background} data-background-motion={backgroundMotion&&enabled&&visible&&inView?"yes":"no"} style={{"--vock-ambient-strength":backgroundIntensity,...(seasonal?{"--season-accent":seasonal.accent}:{})} as CSSProperties} data-lighting={config.lighting?"yes":"no"} data-intro={config.intro?"yes":"no"} aria-labelledby={adminPreview?"hero-admin-title":"hero-title"}>
     {seasonal&&<NewYearAtmosphere campaign={seasonal} previewMotion={seasonPreviewMotion}/>}
     {mode==="depth"&&<div className="vock-depth-atmosphere" aria-hidden="true"><div className="vock-ambient-glow"/><div className="vock-ambient-architecture"/><div className="vock-ambient-grain"/></div>}
     <div key={mode+signature} ref={stage} className="vock-lab-stage" data-motion-running={running?"yes":"no"} data-motion-preference={motionPreference} data-images-ready={ready?"yes":"no"} data-draggable={mode==="depth"&&config.interactive&&enabled?"yes":"no"} aria-hidden="true"
       onPointerDown={e=>{if(mode!=="depth"||!config.interactive||!enabled||e.button!==0)return;drag.current={x:e.clientX,offset:offset.current,id:e.pointerId};timeline.current?.pause();syncDepth.current();try{e.currentTarget.setPointerCapture(e.pointerId)}catch{drag.current=null;syncDepth.current()}}}
       onPointerMove={e=>{if(!drag.current||drag.current.id!==e.pointerId)return;if(e.pointerType==="mouse"&&e.buttons===0){drag.current=null;syncDepth.current();return}offset.current=drag.current.offset-(e.clientX-drag.current.x)/Math.max(30,e.currentTarget.clientWidth/10);repaint.current()}}
       onLostPointerCapture={()=>{drag.current=null;syncDepth.current();if(runningRef.current)timeline.current?.play()}}
       onPointerUp={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)}}
       onPointerCancel={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);drag.current=null;syncDepth.current();if(runningRef.current)timeline.current?.play()}}>
       {mode==="depth"&&shots.length===1?<div className="vock-lab-canvas"><div className="vock-lab-scene">{photo(shots[0],0)}</div></div>:mode==="depth"?<div className="vock-depth-track">{Array.from({length:depthCount},(_,i)=>{const frame=shots[i%shots.length];const waiting=!!fallback&&!loaded.has(frame.src);return <div key={i} data-depth-panel className="vock-depth-panel">{waiting&&photo(fallback!,i,true)}{photo(frame,i,false,waiting)}</div>})}</div>:mode==="layers"?<div className="vock-lab-tiles">{shots.map((frame,i)=><div key={frame.src} className="vock-lab-tile" data-lab-tile>{photo(frame,i)}</div>)}</div>:<div className="vock-lab-canvas">
         {shots.map((frame,i)=><div key={frame.src} className="vock-lab-scene" data-lab-scene>{photo(frame,i)}</div>)}
       </div>}
       {mode==="editorial"&&inset&&<div className="vock-lab-inset">{photo(inset,4,true)}</div>}
     </div>
     <div className="vock-intro vock-lab-copy">
       <NewYearEyebrow ar={ar} eyebrow={eyebrow} campaign={seasonal}/>
       <h1 id={adminPreview?"hero-admin-title":"hero-title"}>{title1} <span>{title2}</span></h1>
       <p className="mx-auto max-w-xl text-sm leading-7 text-neutral-200 sm:text-lg">{description}</p>
       {!actionsBelow&&<div className="vock-hero-actions">{adminPreview?<><span className="btn-primary">{cta}</span><span className="btn-secondary">{ar?"شاهد أعمالنا":"View work"}</span></>:<><Link href="/sets" className="btn-primary">{cta}</Link><Link href="/portfolio" className="btn-secondary">{ar?"شاهد أعمالنا":"View work"}</Link></>}</div>}
     </div>
     {actionsBelow&&<div className="vock-hero-actions vock-depth-actions">{adminPreview?<><span className="btn-primary">{cta}</span><span className="btn-secondary">{ar?"شاهد أعمالنا":"View work"}</span></>:<><Link href="/sets" className="btn-primary">{cta}</Link><Link href="/portfolio" className="btn-secondary">{ar?"شاهد أعمالنا":"View work"}</Link></>}</div>}
     {publicHero&&!adminPreview&&(previewOverride||config.autoplay||choice==="on")&&ready&&<button type="button" className="vock-gallery-access-control" onClick={()=>setChoice(enabled?"off":"on")} aria-label={enabled?(ar?"إيقاف حركة معرض الصور":"Pause photo gallery motion"):(ar?"استئناف حركة معرض الصور":"Resume photo gallery motion")}>{enabled?(ar?"إيقاف الحركة":"Pause gallery"):(ar?"استئناف الحركة":"Resume gallery")}</button>}
   </section>
   {!publicHero&&<div className="vock-lab-toolbar">
     <div className="vock-lab-toolbar-inner">
       {showModes&&<div className="vock-lab-modes" role="group" aria-label={ar?"اختار تصميم الهيرو":"Choose hero design"}>
         {HERO_LAB_MODES.map(item=><button key={item} type="button" aria-pressed={mode===item} onClick={()=>select(item)}>{labels[item][ar?"ar":"en"]}</button>)}
       </div>}
       <button type="button" className="vock-lab-play" data-enabled={enabled?"yes":"no"} onClick={()=>setChoice(enabled?"off":"on")} aria-label={enabled?(ar?"إيقاف حركة الهيرو":"Pause hero motion"):(ar?"تشغيل حركة الهيرو":"Play hero motion")}>
         <span aria-hidden="true" className={enabled?"vock-motion-pause":"vock-motion-play"}/>{enabled?(ar?"إيقاف الحركة":"Pause motion"):(ar?"تشغيل الحركة":"Play motion")}
       </button>
     </div>
     {enabled&&!ready&&<p role="status" className="vock-lab-status">{shots.length<2?(ar?"تعذر تحميل صور كافية للحركة":"Not enough photos available for motion"):(ar?"جاري تحميل صور الحركة…":"Loading motion images…")}</p>}
   </div>}
 </div>;
}

