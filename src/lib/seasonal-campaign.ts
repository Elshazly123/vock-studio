// One published seasonal campaign; date-only boundaries are inclusive in Cairo.
// No database schema changes, external animations, or arbitrary executable styles.
export const SEASON_PRESETS=["new-year","ramadan","eid","black-friday"] as const;
export type SeasonPreset=typeof SEASON_PRESETS[number];
export const SEASON_DENSITIES=["low","balanced","high","none"] as const;
export type SeasonDensity=typeof SEASON_DENSITIES[number];
export type SeasonalCampaign={
 version:1;enabled:boolean;preset:SeasonPreset;start:string;end:string;
 labelEn:string;labelAr:string;greetingEn:string;greetingAr:string;
 accent:string;density:SeasonDensity;logoShimmer:boolean;sectionTransition:boolean;buttonShimmer:boolean;cinematicFestive:boolean;
};
type PresetText=Pick<SeasonalCampaign,"labelEn"|"labelAr"|"greetingEn"|"greetingAr"|"accent"|"density"|"cinematicFestive">;
export const SEASON_TEMPLATES:Record<SeasonPreset,PresetText>={
 "new-year":{labelEn:"2027",labelAr:"2027",greetingEn:"New Year. New Stories.",greetingAr:"سنة جديدة، حكايات جديدة.",accent:"#e5ad76",density:"balanced",cinematicFestive:true},
 ramadan:{labelEn:"Ramadan",labelAr:"رمضان كريم",greetingEn:"A season of meaningful stories.",greetingAr:"رمضان يجمعنا على حكايات جديدة.",accent:"#d5b36e",density:"low",cinematicFestive:false},
 eid:{labelEn:"Eid Mubarak",labelAr:"عيد سعيد",greetingEn:"Make every moment a story.",greetingAr:"خلّي كل لحظة حكاية.",accent:"#e7ba83",density:"low",cinematicFestive:false},
 "black-friday":{labelEn:"Black Friday",labelAr:"بلاك فرايدي",greetingEn:"Make your next story count.",greetingAr:"ابدأ حكايتك الجاية مع VOCK.",accent:"#eb8247",density:"low",cinematicFestive:false}
};
export const DEFAULT_CAMPAIGN:SeasonalCampaign={version:1,enabled:true,preset:"new-year",start:"2026-12-22",end:"2027-01-03",...SEASON_TEMPLATES["new-year"],logoShimmer:true,sectionTransition:true,buttonShimmer:true};
const campaignKeys=Object.keys(DEFAULT_CAMPAIGN);
const displayText=(x:unknown,max:number):x is string=>typeof x==="string"&&x.trim().length>0&&x.length<=max&&!/[\u0000-\u001f\u007f]/.test(x);
export function validSeasonDate(x:unknown):x is string{
 if(typeof x!=="string"||!/^20\d{2}-\d{2}-\d{2}$/.test(x))return false;
 const ms=Date.parse(x+"T00:00:00Z");
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===x;
}
export function parseSeasonCampaign(value:unknown):SeasonalCampaign|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const x=value as Record<string,unknown>;
 const own=(key:string)=>Object.prototype.hasOwnProperty.call(x,key);
 // Normalize pre-cinematic records, including the discarded hats preview, without accepting arbitrary fields.
 if(Object.keys(x).some(k=>!campaignKeys.includes(k)&&k!=="festiveHats")||!campaignKeys.every(k=>k==="cinematicFestive"||own(k))||(own("cinematicFestive")&&typeof x.cinematicFestive!=="boolean")||(own("festiveHats")&&typeof x.festiveHats!=="boolean"))return null;
 if(x.version!==1||typeof x.enabled!=="boolean"||!SEASON_PRESETS.some(p=>p===x.preset)||!SEASON_DENSITIES.some(d=>d===x.density)||!validSeasonDate(x.start)||!validSeasonDate(x.end)||x.start>x.end||
   !displayText(x.labelEn,28)||!displayText(x.labelAr,28)||!displayText(x.greetingEn,72)||!displayText(x.greetingAr,72)||
   typeof x.accent!=="string"||!/^#[0-9a-f]{6}$/i.test(x.accent)||typeof x.logoShimmer!=="boolean"||typeof x.sectionTransition!=="boolean"||typeof x.buttonShimmer!=="boolean")return null;
 const {festiveHats:_discarded,...rest}=x;
 return {...rest,cinematicFestive:own("cinematicFestive")?x.cinematicFestive:x.preset==="new-year",labelEn:x.labelEn.trim(),labelAr:x.labelAr.trim(),greetingEn:x.greetingEn.trim(),greetingAr:x.greetingAr.trim(),accent:x.accent.toLowerCase()} as SeasonalCampaign;
}
const cairo=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"});
export function cairoSeasonDay(now:number):string{
 if(!Number.isFinite(now))return "";
 const fields=cairo.formatToParts(now);
 const part=(key:string)=>fields.find(x=>x.type===key)?.value??"";
 return part("year")+"-"+part("month")+"-"+part("day");
}
export type CampaignStatus="off"|"scheduled"|"active"|"expired";
export function campaignStatus(campaign:SeasonalCampaign,now:number):CampaignStatus{
 if(!campaign.enabled)return "off";
 const day=cairoSeasonDay(now);
 if(!day)return "off";
 if(day<campaign.start)return "scheduled";
 return day>campaign.end?"expired":"active";
}
// The legacy diagnostic URL may force the *default* in preview, but never
// override a saved manager configuration or permit a production override.
export function activeSeasonCampaign(saved:SeasonalCampaign|null,now:number,preview=false,override?:string|string[]):SeasonalCampaign|null{
 const campaign=saved??DEFAULT_CAMPAIGN;
 if(preview&&override==="off")return null;
 if(preview&&override==="2027"&&!saved)return campaign;
 return campaignStatus(campaign,now)==="active"?campaign:null;
}
export function seasonParticleCount(density:SeasonDensity,mobile=false){
 const count={none:0,low:14,balanced:28,high:36}[density];return mobile?Math.ceil(count/2):count;
}
export function canManageSeasons(user:{canSettings:boolean}|null|undefined){return user?.canSettings===true;}
export type SeasonEnvelope={campaign:SeasonalCampaign;updatedAt:string;updatedBy:string};
export function decodeSeasonEnvelope(raw:string):SeasonEnvelope|null{
 try{
  const value=JSON.parse(raw) as Record<string,unknown>,campaign=parseSeasonCampaign(value.campaign);
  if(!campaign||typeof value.updatedAt!=="string"||!Number.isFinite(Date.parse(value.updatedAt))||!displayText(value.updatedBy,120))return null;
  return {campaign,updatedAt:value.updatedAt,updatedBy:value.updatedBy};
 }catch{return null;}
}
export function showCinematicFestive(campaign:SeasonalCampaign|null|undefined){return campaign?.preset==="new-year"&&campaign.cinematicFestive===true;}
export function seasonHeroAttributes(campaign:SeasonalCampaign|null|undefined,previewMotion=false){
 return {
  "data-seasonal":campaign?"yes":undefined,
  "data-season-preset":campaign?.preset,
  "data-new-year":campaign?.preset==="new-year"?"2027":undefined, // compatibility with the original edition
  "data-season-logo":campaign?.logoShimmer?"yes":undefined,
  "data-season-cinematic":showCinematicFestive(campaign)?"yes":undefined,
  "data-season-button":campaign?.buttonShimmer?"yes":undefined,
  "data-season-preview-motion":campaign&&previewMotion?"yes":undefined,
 };
}
