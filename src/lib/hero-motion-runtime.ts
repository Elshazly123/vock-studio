import type {HeroLabMode} from "./hero-lab";
// Explicit user override is separate from normal autoplay and accessibility preferences.
export function heroPlaybackEnabled(choice:"system"|"on"|"off",systemAllowed:boolean,autoplay:boolean,previewOverride:boolean){
 return choice!=="off"&&(choice==="on"||previewOverride||(systemAllowed&&autoplay));
}
// The depth track can fill late panels with an already loaded photograph. Other
// animations still need their complete scene sequence before the timeline starts.
export function heroImagesReady(mode:HeroLabMode,count:number,loaded:number,insetReady:boolean){
 return count>=2&&(mode==="depth"?loaded>=2:loaded===count&&insetReady);
}
