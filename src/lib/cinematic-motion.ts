// Shared presentation rules; no data writes and no new media files.
export const MAX_HOVER_VIDEO_BYTES=10*1024*1024;
/** Same frames twice, so a half-width translation loops with no visible seam. */
export function filmstripLayout(count:number,repeat:boolean){
  const total=Math.max(1,count);
  const compact=Math.min(total,3);
  const copies=repeat?2:1;
  return { desktopWidth:copies*100+"%",compactWidth:copies*total/compact*100+"%",columns:total*copies,compactColumns:compact, duration:(total*3.2).toFixed(1)+"s" };
}
export function filmstripReady(count:number,loaded:ReadonlySet<number>){
  return count>1&&Array.from({length:count},(_,i)=>i).every(i=>loaded.has(i));
}
export type HeroMotionChoice="system"|"on"|"off";
export function heroMotionEnabled(choice:HeroMotionChoice,systemAllowed:boolean){
  return choice==="on"||(choice==="system"&&systemAllowed);
}
export function hoverVideoUrl(asset:{id:string;expectedBytes:number}|undefined,source:{provider:string;url:string}|null){
  if(!asset||!Number.isFinite(asset.expectedBytes)||asset.expectedBytes<=0||asset.expectedBytes>MAX_HOVER_VIDEO_BYTES)return null;
  return source?.provider==="hosted"&&source.url==="/portfolio/media/"+asset.id?source.url:null;
}
export function canAnimatePointer(fine:boolean,reduced:boolean,saveData:boolean,connection?:string){
  return fine&&!reduced&&!saveData&&!["slow-2g","2g","3g"].includes(connection??"");
}
