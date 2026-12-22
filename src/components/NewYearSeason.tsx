"use client";
import {useEffect,useRef,type CSSProperties} from "react";

// Fixed, deliberately spaced particles; no random values or hydration changes.
// x (%) | size (px) | cycle (s) | delay (s) | drift (px) | opacity
const snow = [
 [3.5,3,16,-3,18,.8],[7.8,6,21,-15,-21,.76],[11.4,2,14,-7,23,.72],
 [15.6,4,18,-11,28,.8],[20.5,8,25,-5,-19,.78],[24.5,3,16,-12,15,.66],
 [30,3,19,-5,-22,.6],[36.5,2,14,-10,18,.52],[43.2,3,22,-17,15,.48],
 [52,2,18,-7,-16,.46],[58,3,21,-13,12,.44],[65,2,16,-4,18,.55],
 [70.7,4,20,-14,-19,.75],[75,7,24,-8,25,.8],[80.6,3,17,-5,17,.77],
 [85.3,5,22,-18,-20,.8],[90.2,3,14,-9,20,.8],[95.2,7,25,-11,-25,.84],
 [4,2,18,-12,12,.66],[13,4,23,-19,15,.68],[18.7,3,15,-5,-18,.73],
 [27.8,5,22,-15,18,.62],[34.4,2,18,-13,-14,.6],[47.3,2,19,-3,-15,.38],
 [62.7,3,20,-16,16,.55],[77.2,3,17,-12,-28,.62],[90.6,4,23,-5,-22,.68],
 [97.2,2,15,-6,-16,.76],
] as const;
export function NewYearEyebrow({ar,eyebrow,active}:{ar:boolean;eyebrow:string;active:boolean}){
 if(!active)return <p className="vock-hero-eyebrow font-mono">{eyebrow}</p>;
 return <p className="vock-hero-eyebrow font-mono vock-season-eyebrow">
   <span className="vock-season-year" dir="ltr">2027</span>
   <span className="vock-season-divider" aria-hidden="true"/>
   <span className="vock-season-greeting">{ar?"سنة جديدة، حكايات جديدة.":"New Year. New Stories."}</span>
 </p>;
}
export function NewYearAtmosphere({previewMotion=false}:{previewMotion?:boolean}){
 const layer=useRef<HTMLDivElement>(null);
 useEffect(()=>{
   const el=layer.current,hero=el?.closest("section");
   if(!el||!hero)return;
   const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
   function update(){
     const bounds=hero!.getBoundingClientRect();
     const visible=!document.hidden&&bounds.bottom>0&&bounds.top<window.innerHeight;
     el!.dataset.running=visible&&(!motion.matches||previewMotion)?"yes":"no";
   }
   update();
   const observer=typeof IntersectionObserver!=="undefined"?new IntersectionObserver(update,{threshold:0}):null;
   observer?.observe(hero);
   document.addEventListener("visibilitychange",update);
   window.addEventListener("pageshow",update);
   window.addEventListener("resize",update,{passive:true});
   if(!observer)window.addEventListener("scroll",update,{passive:true});
   if(motion.addEventListener)motion.addEventListener("change",update);else motion.addListener(update);
   return()=>{
     observer?.disconnect();
     document.removeEventListener("visibilitychange",update);
     window.removeEventListener("pageshow",update);
     window.removeEventListener("resize",update);
     if(!observer)window.removeEventListener("scroll",update);
     if(motion.removeEventListener)motion.removeEventListener("change",update);else motion.removeListener(update);
   };
 },[previewMotion]);
 return <div ref={layer} className="vock-new-year-atmosphere" data-running="no" aria-hidden="true">
   <div className="vock-season-leaks"/>
   <div className="vock-season-snow">
    {snow.map(([x,size,cycle,delay,drift,opacity],i)=><span key={i} className="vock-season-flake" data-crystal={size>=6?"yes":"no"} data-mobile={i===0||i===1||i===3||i===4||i===6||i===9||i===12||i===13||i===14||i===15||i===17||i===19||i===26||i===27?"yes":"no"} style={{"--x":x+"%","--size":size+"px","--cycle":cycle+"s","--delay":delay+"s","--drift":drift+"px","--strength":opacity} as CSSProperties}/>)}
   </div>
   <div className="vock-season-stars">
     <span style={{"--sx":"11%","--sy":"18%","--twinkle-delay":"-3s"} as CSSProperties}/>
     <span style={{"--sx":"87%","--sy":"13%","--twinkle-delay":"-7s"} as CSSProperties}/>
     <span style={{"--sx":"23%","--sy":"79%","--twinkle-delay":"-5s"} as CSSProperties}/>
     <span style={{"--sx":"79%","--sy":"82%","--twinkle-delay":"-1s"} as CSSProperties}/>
   </div>
 </div>;
}
