import {conversionId,conversionSource,conversionChannel,conversionEntry,CONVERSION_SESSION_MS,CONVERSION_SOURCES,CONVERSION_CHANNELS,CONVERSION_ENTRIES,CONVERSION_EVENTS,type ConversionSource,type ConversionChannel,type ConversionEntry,type ConversionEvent} from "./conversion-policy";
const CHOICE="vock.analytics.choice.v1",VISIT="vock.analytics.visit.v1";
export const CONVERSION_PREF_EVENT="vock-analytics-preference";
type Visit={id:string;source:ConversionSource;channel:ConversionChannel;entry:ConversionEntry;last:number;seen:ConversionEvent[]};
const inFlight=new Map<string,Promise<boolean>>();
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
  if(!conversionId.test(v.id)||!Number.isFinite(v.last)||Date.now()-v.last>CONVERSION_SESSION_MS||v.last>Date.now()+60000||!Array.isArray(v.seen)||!CONVERSION_SOURCES.includes(v.source))return null;
  // Preserve existing opted-in sessions without fabricating old attribution.
  return {...v,channel:CONVERSION_CHANNELS.includes(v.channel)?v.channel:"unclassified",entry:CONVERSION_ENTRIES.includes(v.entry)?v.entry:"unknown",seen:v.seen.filter(e=>CONVERSION_EVENTS.includes(e))};
 }catch{return null;}
}
export function analyticsVisitId(){return readVisit()?.id;}
export function activeAnalyticsVisit():Visit|null{
 try{
  if(analyticsChoice()!=="yes")return null;
  const query=new URLSearchParams(location.search);
  const source=conversionSource(query.get("utm_source"),document.referrer,location.origin);
  const v=readVisit()??{id:crypto.randomUUID(),source,channel:conversionChannel(source,query.get("utm_medium"),!!query.get("utm_source")?.trim()),entry:conversionEntry(location.pathname),last:Date.now(),seen:[]};
  v.last=Date.now();sessionStorage.setItem(VISIT,JSON.stringify(v));return v;
 }catch{return null;}
}
export function markConversionEvent(id:string,event:ConversionEvent){
 try{
  const v=readVisit();if(!v||v.id!==id)return;
  v.seen=Array.from(new Set<ConversionEvent>([...v.seen,"visit",event]));sessionStorage.setItem(VISIT,JSON.stringify(v));
 }catch{}
}
export function sendConversionEvent(event:ConversionEvent):Promise<boolean>{
 const visit=activeAnalyticsVisit();if(!visit||analyticsChoice()!=="yes")return Promise.resolve(false);
 if(visit.seen.includes(event))return Promise.resolve(true);
 const key=visit.id+":"+event,existing=inFlight.get(key);if(existing)return existing;
 const {id,source,channel,entry}=visit;
 const sending=fetch("/api/conversions",{method:"POST",credentials:"same-origin",keepalive:true,cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,source,channel,entry,event})}).then(async r=>{
  if(!r.ok||!(await r.json()).ok)return false;
  markConversionEvent(id,event);return true;
 }).catch(()=>false).finally(()=>inFlight.delete(key));
 inFlight.set(key,sending);return sending;
}
// Booking remains independent of analytics. Give an unsaved visit a short,
// bounded chance to exist before the real booking is created; never block a
// customer on telemetry or infer an opt-in from a booking.
export async function bookingAnalyticsVisitId(){
 const v=activeAnalyticsVisit();if(!v)return undefined;
 if(!v.seen.includes("booking")){
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{await Promise.race([sendConversionEvent("booking"),new Promise<void>(resolve=>{timer=setTimeout(resolve,400)})]);}
  finally{if(timer)clearTimeout(timer);}
 }
 return analyticsVisitId();
}
