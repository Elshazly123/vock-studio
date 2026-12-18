// Shared presentation rules; no data writes and no new media files.
export const MAX_HOVER_VIDEO_BYTES=10*1024*1024;
export function alternateHeroFrames<T>(frames:readonly T[]):T[]{
  const half=Math.ceil(frames.length/2);
  return [...frames.slice(half),...frames.slice(0,half)];
}
export function isAlternateReady(count:number,loaded:ReadonlySet<number>,compact:boolean){
  const visible=Math.min(count,compact?3:count);
  return visible>1&&Array.from({length:visible},(_,i)=>i).every(i=>loaded.has(i));
}
export function hoverVideoUrl(asset:{id:string;expectedBytes:number}|undefined,source:{provider:string;url:string}|null){
  if(!asset||!Number.isFinite(asset.expectedBytes)||asset.expectedBytes<=0||asset.expectedBytes>MAX_HOVER_VIDEO_BYTES)return null;
  return source?.provider==="hosted"&&source.url==="/portfolio/media/"+asset.id?source.url:null;
}
export function canAnimatePointer(fine:boolean,reduced:boolean,saveData:boolean,connection?:string){
  return fine&&!reduced&&!saveData&&!["slow-2g","2g","3g"].includes(connection??"");
}
