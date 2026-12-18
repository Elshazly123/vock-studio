import {canAnimatePointer} from "./cinematic-motion";
// Hover media is opt-in by pointer intent, never on touch or data-saving connections.
export function permitsPointerMotion(){
  const connection=(navigator as Navigator&{connection?:{saveData?:boolean;effectiveType?:string}}).connection;
  return canAnimatePointer(window.matchMedia("(hover: hover) and (pointer: fine)").matches,window.matchMedia("(prefers-reduced-motion: reduce)").matches,Boolean(connection?.saveData),connection?.effectiveType);
}
