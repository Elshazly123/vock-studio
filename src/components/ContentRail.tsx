"use client";
import { useRef, type ReactNode } from "react";
export default function ContentRail({ children, label, ar, kind = "wide" }: { children: ReactNode; label: string; ar: boolean; kind?: "wide"|"vertical"|"locations"|"instagram" }) {
  const track = useRef<HTMLDivElement>(null);
  function move(forward:boolean) {
    const el=track.current; if(!el) return;
    const rtl=getComputedStyle(el).direction==="rtl";
    el.scrollBy({left:(forward!==rtl?1:-1)*Math.max(120,el.clientWidth*.8),behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  }
  return <div className={`vock-rail vock-rail-${kind}`}>
    <div className="mb-2 flex items-center justify-end gap-2">
      <span className="me-auto text-xs text-neutral-400">{ar?"اسحب للمزيد":"Swipe to explore"}</span>
      <button type="button" className="rail-arrow" onClick={()=>move(false)} aria-label={ar?"السابق":"Previous"}>{ar?"→":"←"}</button>
      <button type="button" className="rail-arrow" onClick={()=>move(true)} aria-label={ar?"التالي":"Next"}>{ar?"←":"→"}</button>
    </div>
    <div ref={track} className="vock-rail-track" tabIndex={0} role="region" aria-label={label}>{children}</div>
  </div>;
}
