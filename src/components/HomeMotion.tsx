"use client";
import {useEffect} from "react";

// Progressive enhancement: all content is visible without JavaScript or with reduced motion.
export default function HomeMotion(){
  useEffect(()=>{
    if(typeof IntersectionObserver==="undefined")return;
    const reduce=window.matchMedia("(prefers-reduced-motion: reduce)");
    const nodes=Array.from(document.querySelectorAll<HTMLElement>(".vock-home-flow [data-vock-reveal]"));
    const animations=new Set<Animation>();
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting)continue;
        observer.unobserve(entry.target);
        if(reduce.matches||!(entry.target instanceof HTMLElement)||typeof entry.target.animate!=="function")continue;
        const animation=entry.target.animate([{opacity:.62,transform:"translate3d(0,12px,0)"},{opacity:1,transform:"translate3d(0,0,0)"}],{duration:620,easing:"cubic-bezier(.2,.75,.25,1)"});
        animations.add(animation);
        animation.onfinish=()=>animations.delete(animation);
      }
    },{threshold:.08});
    for(const node of nodes){if(node.getBoundingClientRect().top>window.innerHeight)observer.observe(node);}
    const motionChange=()=>{if(reduce.matches){observer.disconnect();animations.forEach(a=>a.cancel());animations.clear();}};
    reduce.addEventListener("change",motionChange);
    const header=document.querySelector<HTMLElement>(".vock-site-header");
    const hero=document.querySelector(".vock-hero");
    const headerObserver=header&&hero?new IntersectionObserver(([entry])=>{
      header.toggleAttribute("data-vock-pinned",!entry.isIntersecting&&entry.boundingClientRect.top<0);
    },{threshold:0}):null;
    if(headerObserver&&hero)headerObserver.observe(hero);
    return()=>{observer.disconnect();headerObserver?.disconnect();header?.removeAttribute("data-vock-pinned");animations.forEach(a=>a.cancel());reduce.removeEventListener("change",motionChange);};
  },[]);
  return null;
}
