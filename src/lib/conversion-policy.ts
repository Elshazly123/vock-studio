export const CONVERSION_SOURCES=["facebook","instagram","google","tiktok","whatsapp","direct","other"] as const;
export type ConversionSource=typeof CONVERSION_SOURCES[number];
export const CONVERSION_EVENTS=["visit","portfolio","booking"] as const;
export type ConversionEvent=typeof CONVERSION_EVENTS[number];
export const CONVERSION_SESSION_MS=30*60*1000;
export const CONVERSION_RETENTION_DAYS=90;
export const conversionId=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export function conversionEvent(path:string):ConversionEvent|null {
 if(path==="/portfolio"||/^\/portfolio\/[a-z0-9-]+$/.test(path))return "portfolio";
 if(/^\/book\/[a-z0-9-]+$/.test(path)&&path!=="/book/access"&&path!=="/book/confirm")return "booking";
 return path==="/"||path==="/sets"||path==="/pricing"||/^\/sets\/[a-z0-9-]+$/.test(path)||/^(\/en)?\/services\/[a-z0-9-]+$/.test(path)?"visit":null;
}
export function conversionSource(utm:string|null,referrer:string,origin:string):ConversionSource {
 const value=(utm??"").trim().toLowerCase();
 const aliases:Record<string,ConversionSource>={fb:"facebook",facebook:"facebook",ig:"instagram",instagram:"instagram",google:"google",tiktok:"tiktok",tt:"tiktok",whatsapp:"whatsapp",wa:"whatsapp"};
 if(value&&Object.hasOwn(aliases,value))return aliases[value];
 if(value)return "other";
 if(!referrer)return "direct";
 try{
  const url=new URL(referrer),host=url.hostname.toLowerCase();
  if(url.origin===origin)return "direct";
  const domain=(name:string)=>host===name||host.endsWith("."+name);
  if(domain("facebook.com")||domain("fb.com"))return "facebook";
  if(domain("instagram.com"))return "instagram";
  if(domain("google.com")||domain("google.com.eg"))return "google";
  if(domain("tiktok.com"))return "tiktok";
  if(domain("whatsapp.com")||domain("wa.me"))return "whatsapp";
 }catch{}
 return "other";
}
export function conversionRate(confirmedVisits:number,visits:number){return visits>0?Math.round(1000*confirmedVisits/visits)/10:0;}
export type ConversionRow={source:string;visits:number;portfolio:number;opened:number;submittedVisits:number;confirmedVisits:number;bookings:number;pending:number;confirmed:number;cancelled:number;confirmedValue:number};
