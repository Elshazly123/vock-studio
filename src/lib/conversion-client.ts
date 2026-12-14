import {conversionId,conversionSource,CONVERSION_SESSION_MS,type ConversionSource,type ConversionEvent} from "./conversion-policy";
const CHOICE="vock.analytics.choice.v1",VISIT="vock.analytics.visit.v1";
export const CONVERSION_PREF_EVENT="vock-analytics-preference";
type Visit={id:string;source:ConversionSource;last:number;seen:ConversionEvent[]};
function privacySignal(){return navigator.doNotTrack==="1"||(navigator as Navigator&{globalPrivacyControl?:boolean}).globalPrivacyControl===true;}
export function analyticsChoice():string|null{
 try{return privacySignal()?"no":localStorage.getItem(CHOICE);}catch{return "no";}
}
export function chooseAnalytics(allowed:boolean){
 try{localStorage.setItem(CHOICE,allowed&&!privacySignal()?"yes":"no");if(!allowed||privacySignal())sessionStorage.removeItem(VISIT);}catch{}
 window.dispatchEvent(new Event(CONVERSION_PREF_EVENT));
}
function readVisit():Visit|null{
 try{
  if(analyticsChoice()!=="yes")return null;
  const raw=sessionStorage.getItem(VISIT);if(!raw)return null;
  const v=JSON.parse(raw) as Visit;
  if(!conversionId.test(v.id)||!Number.isFinite(v.last)||Date.now()-v.last>CONVERSION_SESSION_MS||!Array.isArray(v.seen))return null;
  return v;
 }catch{return null;}
}
export function analyticsVisitId(){return readVisit()?.id;}
export function activeAnalyticsVisit():Visit|null{
 try{
  if(analyticsChoice()!=="yes")return null;
  const v=readVisit()??{id:crypto.randomUUID(),source:conversionSource(new URLSearchParams(location.search).get("utm_source"),document.referrer,location.origin),last:Date.now(),seen:[]};
  v.last=Date.now();sessionStorage.setItem(VISIT,JSON.stringify(v));return v;
 }catch{return null;}
}
export function markConversionEvent(id:string,event:ConversionEvent){
 try{
  const v=readVisit();if(!v||v.id!==id)return;
  v.seen=Array.from(new Set<ConversionEvent>([...v.seen,"visit",event]));sessionStorage.setItem(VISIT,JSON.stringify(v));
 }catch{}
}
