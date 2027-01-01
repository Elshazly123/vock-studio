"use client";
import Image from "next/image";
import {useEffect,useState} from "react";
import "./bulbul-avatar.css";

export type BulbulMotion="still"|"greet"|"thinking"|"reply";
const waveAsset="/mascots/bulbul-wave.webp";
let waveLoad:Promise<boolean>|undefined;
function loadWave(){
 if(!waveLoad)waveLoad=new Promise<boolean>(resolve=>{
  const asset=new window.Image();
  asset.onload=()=>resolve(true);
  asset.onerror=()=>{waveLoad=undefined;resolve(false)};
  asset.src=waveAsset;
 });
 return waveLoad;
}

/** Shared identity. No model calls, canvas, video, or animation timers.
 * A real 12-frame greeting is loaded only for motion-enabled greeting surfaces.
 * Static imagery remains visible until the sprite loads or if reduced motion is requested.
 */
export default function BulbulAvatar({size=48,className="",motion="still"}:{size?:number;className?:string;motion?:BulbulMotion}){
 const [waveReady,setWaveReady]=useState(false);
 useEffect(()=>{
  if(motion!=="greet")return;
  let live=true;
  const media=window.matchMedia("(prefers-reduced-motion: reduce)");
  const sync=()=>{
   if(media.matches){setWaveReady(false);return}
   void loadWave().then(ready=>{if(live&&!media.matches)setWaveReady(ready)});
  };
  sync();media.addEventListener("change",sync);
  return ()=>{live=false;media.removeEventListener("change",sync)};
 },[motion]);
 return <span className={"bulbul-avatar "+className} style={{width:size,height:size}} aria-hidden="true" data-motion={motion} data-wave-ready={motion==="greet"&&waveReady}>
  <Image src="/mascots/bulbul.webp" width={size} height={size} alt="" draggable={false} unoptimized />
  {motion==="greet"&&<span className="bulbul-wave-frame" aria-hidden="true"/>}
 </span>
}
