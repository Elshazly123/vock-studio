"use client";
import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from "react";
export default function ContentRail({ children, label, ar, kind = "wide" }: { children: ReactNode; label: string; ar: boolean; kind?: "wide"|"vertical"|"locations"|"instagram" }) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{id:number;x:number;left:number;moved:boolean}|null>(null);
  const suppressClick=useRef(false);
  const [edges,setEdges]=useState({previous:false,next:false});
  useEffect(()=>{
    const el=track.current; if(!el)return;
    const update=()=>{const extent=Math.max(0,el.scrollWidth-el.clientWidth),pos=Math.abs(el.scrollLeft);setEdges(old=>{
      const previous=pos>2,next=extent-pos>2;return old.previous===previous&&old.next===next?old:{previous,next};
    });};
    const ro=typeof ResizeObserver!=="undefined"?new ResizeObserver(update):null;ro?.observe(el);if(el.firstElementChild)ro?.observe(el.firstElementChild);window.addEventListener("resize",update);
    el.addEventListener("scroll",update,{passive:true});update();
    return()=>{ro?.disconnect();window.removeEventListener("resize",update);el.removeEventListener("scroll",update)};
  },[children]);
  function move(forward:boolean) {
    const el=track.current; if(!el) return;
    const rtl=getComputedStyle(el).direction==="rtl";
    el.scrollBy({left:(forward!==rtl?1:-1)*Math.max(120,el.clientWidth*.8),behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  }
  function down(e:PointerEvent<HTMLDivElement>){
    suppressClick.current=false;
    if(e.pointerType!=="mouse"||e.button!==0||e.target instanceof Element&&e.target.closest("button, input, textarea, select, dialog"))return;
    const el=track.current;if(el&&el.scrollWidth>el.clientWidth+2)drag.current={id:e.pointerId,x:e.clientX,left:el.scrollLeft,moved:false};
  }
  function movePointer(e:PointerEvent<HTMLDivElement>){
    const d=drag.current,el=track.current;if(!d||!el||e.pointerId!==d.id)return;
    if(e.buttons!==1){finish(e);return}
    const dx=e.clientX-d.x;if(!d.moved&&Math.abs(dx)<8)return;
    if(!d.moved){d.moved=true;el.setPointerCapture(e.pointerId);el.classList.add("is-dragging");}
    el.scrollLeft=d.left-dx;e.preventDefault();
  }
  function finish(e:PointerEvent<HTMLDivElement>){
    const el=track.current,d=drag.current;if(!el||!d||d.id!==e.pointerId)return;
    suppressClick.current=d.moved;drag.current=null;el.classList.remove("is-dragging");if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);
  }
  return <div className={`vock-rail vock-rail-${kind}`}>
    {(edges.previous||edges.next)&&<div className="vock-rail-controls mb-2 flex items-center justify-end gap-2">
      <span className="me-auto text-xs text-neutral-400">{ar?"اسحب للاستكشاف":"Swipe to explore"}</span>
      <button type="button" className="rail-arrow" disabled={!edges.previous} onClick={()=>move(false)} aria-label={ar?"السابق":"Previous"}>{ar?"→":"←"}</button>
      <button type="button" className="rail-arrow" disabled={!edges.next} onClick={()=>move(true)} aria-label={ar?"التالي":"Next"}>{ar?"←":"→"}</button>
    </div>}
    <div ref={track} className="vock-rail-track" tabIndex={0} role="region" aria-label={label} onPointerDown={down} onPointerMove={movePointer} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish} onPointerLeave={e=>{if(!drag.current?.moved)finish(e)}} onDragStart={e=>{if(drag.current)e.preventDefault()}} onClickCapture={e=>{if(suppressClick.current&&e.detail!==0){e.preventDefault();e.stopPropagation();suppressClick.current=false;}}}>{children}</div>
  </div>;
}
