import type {Metadata} from "next";
import type {Locale} from "./i18n";
export const OFFICIAL_ORIGIN="https://vockstudio.com";
export function publicIndexing(env:Record<string,string|undefined>=process.env){
 return env.VERCEL_ENV==="production"&&env.VOCK_VPS_REHEARSAL!=="1";
}
export function seoText(value:string,max=160){
 const clean=value.replace(/\s+/g," ").trim();
 return clean.length<=max?clean:clean.slice(0,max-1).trimEnd()+"…";
}
export function publicMetadata(path:string,title:string,description:string,locale:Locale,options:{languages?:Record<string,string>;noindex?:boolean;image?:string}={}):Metadata{
 const allowed=publicIndexing()&&!options.noindex;
 const url=OFFICIAL_ORIGIN+path;
 const name=seoText(title,100),desc=seoText(description);
 return {title:name,description:desc,
  robots:{index:allowed,follow:allowed},
  ...(allowed?{alternates:{canonical:url,...(options.languages?{languages:options.languages}:{})}}:{}),
  openGraph:{title:name+" | VOCK Studio",description:desc,siteName:"VOCK Studio",locale:locale==="ar"?"ar_EG":"en_US",type:"website",...(allowed?{url}:{}),...(options.image?{images:[{url:options.image,alt:name}]}:{})},
  twitter:{card:"summary_large_image",title:name+" | VOCK Studio",description:desc,...(options.image?{images:[options.image]}:{})}
 };
}
export function jsonLd(value:unknown){return JSON.stringify(value).replace(/</g,"\\u003c");}
