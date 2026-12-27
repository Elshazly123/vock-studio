import {basePublicPath} from "./public-language";
export const CONVERSION_SOURCES=["facebook","instagram","google","tiktok","whatsapp","direct","other"] as const;
export type ConversionSource=typeof CONVERSION_SOURCES[number];
export const CONVERSION_CHANNELS=["paid","organic","social","messaging","referral","direct","unclassified"] as const;
export type ConversionChannel=typeof CONVERSION_CHANNELS[number];
export const CONVERSION_ENTRIES=["home","services","pricing","sets","portfolio","booking","assistant","unknown"] as const;
export type ConversionEntry=typeof CONVERSION_ENTRIES[number];
export const CONVERSION_EVENTS=["visit","portfolio","booking","service","video","whatsapp","package","quote","assistant","assistant_result","assistant_booking","assistant_quote"] as const;
export type ConversionEvent=typeof CONVERSION_EVENTS[number];
export const CONVERSION_SESSION_MS=30*60*1000;
export const CONVERSION_RETENTION_DAYS=90;
export const conversionId=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export function conversionEntry(rawPath:string):ConversionEntry {
 const path=basePublicPath(rawPath);
 if(path==="/")return "home";
 if(path==="/portfolio"||/^\/portfolio\/[a-z0-9-]+$/.test(path)&&!["/portfolio/upload","/portfolio/media","/portfolio/cover"].includes(path))return "portfolio";
 if(/^\/book\/[a-z0-9-]+$/.test(path)&&path!=="/book/access"&&path!=="/book/confirm")return "booking";
 if(path==="/assistant")return "assistant";
 if(path==="/pricing")return "pricing";
 if(path==="/sets"||/^\/sets\/[a-z0-9-]+$/.test(path))return "sets";
 if(/^(\/en)?\/services\/[a-z0-9-]+$/.test(path))return "services";
 return "unknown";
}
export function conversionEvent(path:string):ConversionEvent|null {
 const entry=conversionEntry(path);
 return entry==="unknown"?null:entry==="portfolio"?"portfolio":entry==="booking"?"booking":entry==="services"?"service":entry==="assistant"?"assistant":"visit";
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
  if(["google.com","google.com.eg","google.co.uk","google.ae","google.de","google.fr","google.com.sa"].some(domain))return "google";
  if(domain("tiktok.com"))return "tiktok";
  if(domain("whatsapp.com")||domain("wa.me"))return "whatsapp";
 }catch{}
 return "other";
}
// Only a fixed channel classification is retained; no arbitrary UTM value,
// click ID, referrer URL, campaign name or visitor contact information is saved.
export function conversionChannel(source:ConversionSource,medium:string|null,explicitSource:boolean):ConversionChannel{
 const value=(medium??"").trim().toLowerCase().replace(/[- ]/g,"_");
 if(["cpc","ppc","cpm","paid","paid_social","paid_search","paid_video","display","ads"].includes(value))return "paid";
 if(["organic","organic_search","seo","organic_social"].includes(value))return "organic";
 if(["social","social_media"].includes(value))return "social";
 if(["message","messaging","whatsapp","sms"].includes(value))return "messaging";
 if(["referral","affiliate","email"].includes(value))return "referral";
 if(value)return "unclassified";
 if(source==="direct")return "direct";
 if(explicitSource)return "unclassified";
 if(source==="google")return "organic";
 if(["facebook","instagram","tiktok"].includes(source))return "social";
 if(source==="whatsapp")return "messaging";
 return "referral";
}
export function conversionRate(convertedVisits:number,visits:number){return visits>0?Math.round(1000*convertedVisits/visits)/10:0;}
export type ConversionRow={source:string;channel:string;entry:string;visits:number;portfolio:number;opened:number;services:number;packages:number;videos:number;whatsapp:number;quotes:number;receipts:number;submittedVisits:number;confirmedVisits:number;bookings:number;pending:number;confirmed:number;cancelled:number;confirmedValue:number;assistantVisits:number;assistantResults:number;assistantBookingClicks:number;assistantQuoteClicks:number;assistantConfirmedVisits:number};
