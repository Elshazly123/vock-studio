"use client";
import {useEffect,useRef,type CSSProperties} from "react";
import {seasonParticleCount,showCinematicFestive,type SeasonalCampaign} from "@/lib/seasonal-campaign";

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
 [5.5,2,21,-9,12,.55],[17,3,18,-13,16,.61],[28.4,2,23,-6,-21,.52],[39,3,20,-10,13,.42],
 [61,2,19,-8,19,.42],[72,3,21,-16,-18,.62],[84,2,18,-11,22,.58],[96,3,23,-15,-15,.65],
] as const;
// Deliberately irregular, deterministic light trails (not a random particle engine).
const burstRays=[
 [3,31,22,.78],[18,39,13,.56],[38,33,24,.9],[59,37,15,.5],[77,29,20,.68],
 [97,40,17,.83],[114,33,12,.48],[135,29,24,.85],[152,40,16,.7],[170,33,19,.57],
 [191,37,21,.9],[210,32,15,.65],[228,42,12,.54],[247,30,22,.8],[265,37,18,.93],
 [286,28,23,.65],[303,40,13,.56],[325,35,25,.87],[344,29,15,.64],
 [8,13,11,.64],[54,19,8,.5],[103,14,13,.78],[149,17,10,.64],[201,14,12,.7],
 [243,16,8,.59],[293,15,14,.8],[333,18,9,.54]
] as const;
function GoldenBurst({side}:{side:"left"|"right"}){
 return <div className={"vock-gold-burst vock-gold-burst--"+side}>
  {burstRays.map(([angle,distance,length,strength],index)=><span key={index} style={{"--ray-angle":angle+"deg","--ray-distance":distance+"px","--ray-length":length+"px","--ray-alpha":strength} as CSSProperties}/>)}
 </div>;
}
function CinematicNewYearDetails(){
 return <div className="vock-cinematic-season-details" aria-hidden="true">
  <div className="vock-copper-frame"/>
  <GoldenBurst side="left"/><GoldenBurst side="right"/>
  {(["left","right"] as const).map(side=><div className={"vock-season-ornaments vock-season-ornaments--"+side} key={side}>
   {(side==="left"?["bauble","star","crystal"]:["crystal","bauble","star"]).map(shape=><span className="vock-season-ornament" data-shape={shape} key={shape}><span className="vock-season-ornament-jewel"/></span>)}
  </div>)}
 </div>;
}
export function NewYearEyebrow({ar,eyebrow,campaign}:{ar:boolean;eyebrow:string;campaign:SeasonalCampaign|null|undefined}){
 if(!campaign)return <p className="vock-hero-eyebrow font-mono">{eyebrow}</p>;
 return <p className="vock-hero-eyebrow font-mono vock-season-eyebrow">
   <span className="vock-season-year" dir="auto">{ar?campaign.labelAr:campaign.labelEn}</span>
   <span className="vock-season-divider" aria-hidden="true"/>
   <span className="vock-season-greeting">{ar?campaign.greetingAr:campaign.greetingEn}</span>
 </p>;
}
export function NewYearAtmosphere({campaign,previewMotion=false}:{campaign:SeasonalCampaign;previewMotion?:boolean}){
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
 const count=seasonParticleCount(campaign.density);
 const mobileCount=seasonParticleCount(campaign.density,true);
 const particleIndices=campaign.density==="low"?[0,1,3,4,6,9,12,13,14,15,17,19,26,27]:Array.from({length:count},(_,i)=>i);
 const mobileIndices=campaign.density==="low"?new Set([0,3,6,12,14,17,26]):new Set([0,1,3,4,6,9,12,13,14,15,17,19,26,27,28,31,33,35].slice(0,mobileCount));
 return <div ref={layer} className="vock-new-year-atmosphere" data-running="no" aria-hidden="true">
   <div className="vock-season-leaks"/>
   {showCinematicFestive(campaign)&&<CinematicNewYearDetails/>}
   <div className="vock-season-snow">
    {particleIndices.map(i=>{const [x,size,cycle,delay,drift,opacity]=snow[i];return <span key={i} className="vock-season-flake" data-crystal={size>=6?"yes":"no"} data-mobile={mobileIndices.has(i)?"yes":"no"} style={{"--x":x+"%","--size":size+"px","--cycle":cycle+"s","--delay":delay+"s","--drift":drift+"px","--strength":opacity} as CSSProperties}/>})}
   </div>
   {count>0&&<div className="vock-season-stars">
     <span style={{"--sx":"11%","--sy":"18%","--twinkle-delay":"-3s"} as CSSProperties}/>
     <span style={{"--sx":"87%","--sy":"13%","--twinkle-delay":"-7s"} as CSSProperties}/>
     <span style={{"--sx":"23%","--sy":"79%","--twinkle-delay":"-5s"} as CSSProperties}/>
     <span style={{"--sx":"79%","--sy":"82%","--twinkle-delay":"-1s"} as CSSProperties}/>
   </div>}
 </div>;
}

export function SeasonSeam({campaign}:{campaign:SeasonalCampaign|null|undefined}){
 if(!campaign?.sectionTransition)return null;
 return <div className="vock-season-seam" style={{"--season-accent":campaign.accent} as CSSProperties} aria-hidden="true"/>;
}
