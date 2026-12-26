import type {Metadata} from "next";
import type {Locale} from "./i18n";
import {localizedPublicPath,alternatePublicPaths} from "./public-language";
export const OFFICIAL_ORIGIN="https://vockstudio.com";
export function publicIndexing(env:Record<string,string|undefined>=process.env){
 return env.VERCEL_ENV==="production"&&env.VOCK_VPS_REHEARSAL!=="1";
}
export function seoText(value:string,max=160){
 const clean=value.replace(/\s+/g," ").trim();
 return clean.length<=max?clean:clean.slice(0,max-1).trimEnd()+"…";
}
export function canonicalPublicUrl(path:string,locale:Locale){return OFFICIAL_ORIGIN+localizedPublicPath(path,locale);}
export function languageAlternates(path:string){
 const paths=alternatePublicPaths(path);
 return paths?Object.fromEntries(Object.entries(paths).map(([lang,href])=>[lang,OFFICIAL_ORIGIN+href])):undefined;
}
export function publicMetadata(path:string,title:string,description:string,locale:Locale,options:{languages?:Record<string,string>;noindex?:boolean;image?:string}={}):Metadata{
 const allowed=publicIndexing()&&!options.noindex;
 const url=canonicalPublicUrl(path,locale),languages=options.languages??languageAlternates(path);
 const name=seoText(title,100),desc=seoText(description),branded=name.endsWith("VOCK Studio")?name:name+" | VOCK Studio";
 return {title:{absolute:branded},description:desc,
  robots:{index:allowed,follow:allowed},
  ...(allowed?{alternates:{canonical:url,...(languages?{languages}:{})}}:{}),
  openGraph:{title:branded,description:desc,siteName:"VOCK Studio",locale:locale==="ar"?"ar_EG":"en_US",type:"website",...(allowed?{url}:{}),...(options.image?{images:[{url:options.image,alt:name}]}:{})},
  twitter:{card:"summary_large_image",title:branded,description:desc,...(options.image?{images:[options.image]}:{})}
 };
}
export function breadcrumbData(items:readonly {name:string;path:string}[],locale:Locale){
 return {"@context":"https://schema.org","@type":"BreadcrumbList",itemListElement:items.map((item,i)=>({"@type":"ListItem",position:i+1,name:item.name,item:canonicalPublicUrl(item.path,locale)}))};
}
export function jsonLd(value:unknown){return JSON.stringify(value).replace(/</g,"\\u003c");}
