import {publicCatalogUrl} from "./catalog-blob-policy";

export const INSTAGRAM_SHOWCASE_ID="instagram-showcase-v1";
export const INSTAGRAM_SHOWCASE_TAG="vock:instagram-showcase:v2";
export const INSTAGRAM_LIMIT=30;
export const INSTAGRAM_HOME_LIMIT=12;
export const MAX_COVER_BYTES=120*1024;
export type InstagramCover={url:string;cover:string};
export type InstagramCard={url:string;cover:string|null};
// Original covers of the studio's existing published posts; explicit admin changes take precedence.
export const INITIAL_INSTAGRAM_COVERS:InstagramCover[]=[{"url":"https://www.instagram.com/reel/DemkhTJEWQO/","cover":"/images/instagram/DemkhTJEWQO.jpg"},{"url":"https://www.instagram.com/p/Df5FtI4Bv8b/","cover":"/images/instagram/Df5FtI4Bv8b.jpg"},{"url":"https://www.instagram.com/reel/DgAnDfFQp5P/","cover":"/images/instagram/DgAnDfFQp5P.jpg"}];

export function normalizeInstagramPostUrl(input:unknown):string|null{
 if(typeof input!=="string"||input.length>2048)return null;
 try{
  const u=new URL(input.trim());
  if(u.protocol!=="https:"||!["instagram.com","www.instagram.com"].includes(u.hostname)||u.port||u.username||u.password)return null;
  const m=/^\/(p|reel|reels|tv)\/([A-Za-z0-9_-]{3,64})\/?$/.exec(u.pathname);
  return m?"https://www.instagram.com/"+(m[1]==="reels"?"reel":m[1])+"/"+m[2]+"/":null;
 }catch{return null}
}
export function instagramProfile(input:unknown):string|null{
 if(typeof input!=="string"||input.length>2048)return null;
 try{
  const u=new URL(input);
  if(u.protocol!=="https:"||!["instagram.com","www.instagram.com"].includes(u.hostname)||u.port||u.username||u.password)return null;
  const m=/^\/([A-Za-z0-9._]{1,30})\/?$/.exec(u.pathname);
  return m&&!["p","reel","reels","tv","accounts","explore","share"].includes(m[1].toLowerCase())?"https://www.instagram.com/"+m[1]+"/":null;
 }catch{return null}
}
export function instagramPostType(url:string){return /\/(?:reel|tv)\//.test(url)?"video":"post";}
export function validInstagramCover(cover:unknown):cover is string{
 return typeof cover==="string"&&(INITIAL_INSTAGRAM_COVERS.some(c=>c.cover===cover)||publicCatalogUrl(cover)||/^\/catalog-media\/[a-f0-9]{64}\.jpg$/.test(cover)||
 (cover.length<=Math.ceil(MAX_COVER_BYTES/3)*4+23&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(cover)));
}
export function decodeInstagramLinks(raw:string|null|undefined):string[]{
 try{const a:unknown=JSON.parse(raw??"[]");if(!Array.isArray(a))return [];
 return [...new Set(a.map(normalizeInstagramPostUrl).filter((u):u is string=>u!==null))].slice(0,INSTAGRAM_LIMIT);}catch{return []}
}
export function decodeInstagramCovers(raw:string|null|undefined):InstagramCover[]{
 try{const a:unknown=JSON.parse(raw??"[]");if(!Array.isArray(a))return [];
 const covers=new Map<string,string>();
 for(const row of a.slice(0,INSTAGRAM_LIMIT)){if(!row||typeof row!=="object")continue;const url=normalizeInstagramPostUrl(row.url);if(url&&validInstagramCover(row.cover))covers.set(url,row.cover)}
 return [...covers].map(([url,cover])=>({url,cover}));}catch{return []}
}
export function instagramCards(links:readonly string[],covers:readonly InstagramCover[],limit=INSTAGRAM_HOME_LIMIT):InstagramCard[]{
 const map=new Map(covers.map(c=>[c.url,c.cover]));
 return [...new Set(links.map(normalizeInstagramPostUrl).filter((u):u is string=>u!==null))].slice(0,limit).map(url=>({url,cover:map.get(url)??null}));
}
