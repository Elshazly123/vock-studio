"use client";
import {usePathname} from "next/navigation";
import {useEffect,useRef} from "react";

export default function PublicPageTransition(){
 const path=usePathname();
 const previous=useRef(path);
 useEffect(()=>{
  const old=previous.current;previous.current=path;
  if(!path||old===path||!/^\/(?:$|(?:sets|portfolio|pricing|services|en\/services)(?:\/|$))/.test(path)||path.startsWith("/portfolio/upload/")||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const main=document.querySelector("main");
  if(!main||typeof main.animate!=="function")return;
  const animation=main.animate([{opacity:.76},{opacity:1}],{duration:260,easing:"ease-out"});
  return()=>animation.cancel();
 },[path]);
 return null;
}
