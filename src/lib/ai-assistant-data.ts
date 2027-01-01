import {prisma} from "./prisma";
import {getContactSettings} from "./settings";
import {getDepositPolicy} from "./deposit-policy";
import {currentCancellationHours} from "./cancellation-policy";
import {readContactPackages} from "./contact-package-catalog";
import {parseCategory,localizeCategory,cancellationPolicy,hasStudioWhatsApp,toWhatsappLink} from "./types";
import {sessionTiers,sessionDuration} from "./public-package-catalog";
import {localizedPublicPath} from "./public-language";
import {permittedCategories,recommendSales,validPublicPrice,serviceForCategory,type RecommendationInput} from "./sales-assistant-policy";
import type {Control} from "./ai-foundation-policy";
import type {CustomerTopic,Language} from "./ai-assistant-policy";
import type {CatalogueChoice} from "./bulbul-catalogue-dialogue";
export type Fact={label:string;value:string};
export type Action={label:string;href:string;kind?:"book"|"contact"|"quote";external?:boolean};
export type Answer={summary:string;facts:Fact[];actions:Action[]};
const money=(n:number,l:Language)=>new Intl.NumberFormat(l==="ar"?"ar-EG":"en-EG",{maximumFractionDigits:2}).format(n)+(l==="ar"?" جنيه":" EGP");
async function catalog(control:Control,topic:CustomerTopic){
 const rows=await prisma.pricingCategory.findMany({where:{isActive:true},orderBy:{sortOrder:"asc"},select:{id:true,key:true,label:true,labelEn:true,includes:true,includesEn:true,tiers:{orderBy:{hours:"asc"},select:{id:true,hours:true,price:true,original:true}}}});
 const categories=permittedCategories(rows.map(parseCategory),control,topic);
 const keys=new Set(categories.map(c=>c.key));
 const offers=(await readContactPackages(prisma)).filter(o=>keys.has(o.serviceKey)&&validPublicPrice(o.price));
 return {categories,offers};
}
// Read the same active public catalogue as the website, without the FAQ's
// 18-fact truncation or assuming an active package is a discounted promo.
export async function customerCatalogueChoices(topic:CustomerTopic,l:Language,control:Control):Promise<CatalogueChoice[]>{
 const {categories,offers}=await catalog(control,topic);
 const result:CatalogueChoice[]=[];
 for(const c of categories){
  const service=serviceForCategory(c.key);if(!service)continue;
  const label=localizeCategory(c,l).label;
  for(const tier of sessionTiers(c))if(validPublicPrice(tier.price)){
   result.push({id:"session:"+tier.id,service,intent:"session",quantity:tier.hours,title:label+" · "+sessionDuration(tier.hours,l),price:tier.price,original:validPublicPrice(tier.original)&&tier.original>tier.price?tier.original:null});
  }
 }
 for(const offer of offers){
  const c=categories.find(c=>c.key===offer.serviceKey),service=serviceForCategory(offer.serviceKey);
  if(!c||!service||!Number.isSafeInteger(offer.quantity)||offer.quantity<1)continue;
  const label=localizeCategory(c,l).label;
  const unit=offer.unit==="reels"?offer.quantity+(l==="ar"?" ريلز":" reels"):sessionDuration(offer.quantity,l);
  const title=label+" · "+(l==="ar"?"باقة ":"package ")+unit;
  result.push({id:offer.id,service,intent:offer.unit==="reels"?"reels_count":"hours_package",quantity:offer.quantity,title:offer.name?title+" ("+offer.name.slice(0,60)+")":title,price:offer.price,original:null});
 }
 return result;
}
export async function customerRecommendation(input:RecommendationInput,control:Control){
 const [{categories,offers},policy,settings]=await Promise.all([catalog(control,input.service),getDepositPolicy(),getContactSettings()]);
 return recommendSales(input,categories,offers,policy,settings.whatsappNumber);
}
export async function customerAnswer(topic:CustomerTopic,l:Language,control:Control):Promise<Answer>{
 const t=(a:string,b:string)=>l==="ar"?a:b;
 const path=(p:string)=>localizedPublicPath(p,l);
 const actions:Action[]=[{label:t("الأسعار والباقات","Pricing & packages"),href:path("/pricing")},{label:t("اختيار لوكيشن والحجز","Choose a set & book"),href:path("/sets"),kind:"book"}];
 const facts:Fact[]=[];
 if(topic==="contact"){
  const settings=await getContactSettings();
  facts.push({label:t("عنوان الاستوديو","Studio address"),value:settings.address});
  if(hasStudioWhatsApp(settings.whatsappNumber))actions.unshift({label:t("تواصل مع الفريق على واتساب","Contact the studio on WhatsApp"),href:toWhatsappLink(settings.whatsappNumber),kind:"contact",external:true});
  return {summary:t("تواصل مع فريق VOCK للتفاصيل والتأكيد. لن يرسل المساعد رسالة تلقائيًا.","Contact the VOCK team for details and confirmation. The assistant sends no automatic messages."),facts,actions};
 }
 if(topic==="policy"){
  const [p,hours]=await Promise.all([getDepositPolicy(),currentCancellationHours(prisma)]);
  facts.push({label:t("العربون الأساسي","Standard deposit"),value:p.standardPercent+"%"},{label:t("عربون اللوكيشن أقل من الحد","Location deposit below threshold"),value:p.lowLocationPercent+"% · "+money(p.locationThreshold,l)},{label:t("الحد الأدنى للعربون","Minimum deposit"),value:money(p.minimumAmount,l)},{label:t("الإلغاء والاسترداد","Cancellation & refunds"),value:cancellationPolicy(l,hours)});
  return {summary:t("الشروط الحالية للحجوزات الجديدة. حجز قائم يخضع للشروط المتفق عليها وقت الحجز؛ الفريق يراجع المدفوعات والاسترداد. لا تدخل بيانات دفع هنا.","Current terms for new bookings. Existing bookings follow their agreed terms; the team reviews payments and refunds. Never enter payment details here."),facts,actions:[...actions,{label:t("السياسة","Policy"),href:path("/policy")}]};
 }
 if(topic==="booking")return {summary:t("اختار الخدمة والباقة والسيت ثم التاريخ والوقت. التوافر الحقيقي في شاشة الحجز والحجز يتأكد فقط بعد مراجعة الدفع من الفريق. باقات الساعات والريلز بالعدد مع الفريق مباشرة.","Select the service, package, set, date and time. Check live availability in the booking flow; the team confirms only after payment review. Hours and reel-count packages are handled by the team."),facts,actions:[...actions,{label:t("متابعة حجز سابق","Access an existing booking"),href:"/book/access"}]};
 const {categories,offers}=await catalog(control,topic);
 for(const c of categories){const localized=localizeCategory(c,l),label=localized.label;if(localized.includes.length)facts.push({label:label+" · "+t("يشمل حسب الكتالوج","Catalogue inclusions"),value:localized.includes.slice(0,8).join(" · ").slice(0,500)});for(const p of sessionTiers(c).filter(p=>validPublicPrice(p.price)).slice(0,6))facts.push({label:label+" · "+sessionDuration(p.hours,l),value:money(p.price,l)})}
 for(const o of offers.slice(0,8))facts.push({label:(o.name||localizeCategory(categories.find(c=>c.key===o.serviceKey)!,l).label)+" · "+o.quantity+(o.unit==="reels"?t(" ريلز"," reels"):t(" ساعة"," h"))+t(" · الحجز والدفع مع الفريق"," · booking/payment via studio team"),value:money(o.price,l)});
 return {summary:facts.length?t("دي الأسعار الحالية من الكتالوج. الباقات الخاصة والدفع الخاص بها مع فريق الاستوديو، والجلسات العادية من صفحة الحجز.","These are current catalogue prices. Custom packages and their payments are handled by the studio team; regular sessions use the booking page."):t("لا توجد أسعار متاحة لهذا الاختيار في المساعد حاليًا. راجع الكتالوج أو تواصل مع الفريق لعرض سعر.","No prices are currently available for this selection in the assistant. Review the catalogue or contact the team for a quote."),facts:facts.slice(0,18),actions};
}

