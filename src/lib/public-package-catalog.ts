import {packageQuery} from "./package-choice";
import {isHoursPackage,type PricingCategoryData} from "./types";

// Exactly the sessions that can be booked by the public wizard. Contact-only
// hours offers are displayed separately, never converted into a session.
export function sessionTiers(category:PricingCategoryData) {
 return category.tiers.filter(t=>Number.isInteger(t.hours)&&t.hours>=1&&t.hours<=24&&!isHoursPackage(category.key,t.hours));
}
export function publicSessionCategories(categories:PricingCategoryData[]) {
 return categories.map(c=>({...c,tiers:sessionTiers(c)}));
}
export function resolvePublicPackage(categories:PricingCategoryData[],id:unknown,hours:unknown) {
 const query=packageQuery(id,hours);
 if(!query)return null;
 const category=categories.find(c=>c.id===id);
 const tier=category&&sessionTiers(category).find(t=>t.hours===Number(hours));
 return category&&tier?{category,tier,query}:null;
}
export function selectedPublicService(categories:PricingCategoryData[],key:unknown) {
 return typeof key==="string"?categories.find(c=>c.key===key)?.key:undefined;
}

export function sessionDuration(hours:number,locale:"ar"|"en") {
 if(locale==="en")return hours+" "+(hours===1?"hour":"hours");
 return hours===1?"ساعة واحدة":hours===2?"ساعتين":hours+" "+(hours<=10?"ساعات":"ساعة");
}
