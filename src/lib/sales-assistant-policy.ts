import {customerTopics,customerTopic,parseAssistantInput,type CustomerTopic,type Language} from "./ai-assistant-policy";
import {allowedTopic,type Control} from "./ai-foundation-policy";
import {packageQuery} from "./package-choice";
import {localizedPublicPath} from "./public-language";
import {sessionTiers,sessionDuration} from "./public-package-catalog";
import {depositFor,localizeCategory,hasStudioWhatsApp,toWhatsappLink,type PricingCategoryData,type DepositPolicyData} from "./types";
import type {ContactPackage} from "./contact-package-catalog";
export const salesServices=["location","reels","podcast","photography","editing"] as const;
export type SalesService=typeof salesServices[number];
export const salesIntents=["session","hours_package","reels_count","custom"] as const;
export type SalesIntent=typeof salesIntents[number];
export type RecommendationInput={kind:"recommend";locale:Language;service:SalesService;intent:SalesIntent;quantity:number;budget:number|null};
export type FaqInput={kind:"faq";locale:Language;topic:CustomerTopic};
export type SalesRequest=RecommendationInput|FaqInput;
export type SalesOption={id:string;title:string;description:string;quantity?:number;price:number;deposit:number|null;balance:number|null;includes:string[];action:{kind:"book"|"contact";label:string;href:string;external:boolean}};
export type SalesRecommendation={kind:"recommend";mode:"local";service:SalesService;intent:SalesIntent;status:"matched"|"over_budget"|"no_match"|"custom";summary:string;options:SalesOption[];quote:{label:string;href:string;external:boolean};checkedAt:string};
const tr=(l:Language,a:string,b:string)=>l==="ar"?a:b;
export function serviceLabel(service:SalesService,l:Language){return ({
 location:["إيجار لوكيشن","Studio rental"],reels:["تصوير ريلز","Reels"],podcast:["تصوير بودكاست","Podcast"],photography:["تصوير فوتوغرافي","Photography"],editing:["المونتاج","Editing"]
 }[service][l==="ar"?0:1])}
export function intentsFor(s:SalesService):SalesIntent[]{return s==="editing"?["custom"]:s==="reels"?["session","reels_count","hours_package","custom"]:s==="location"||s==="podcast"?["session","hours_package","custom"]:["session","custom"]}
export function intentLabel(intent:SalesIntent,l:Language){return ({session:["جلسة تصوير واحدة بالساعات","Single session by hours"],hours_package:["باقة ساعات بالتواصل مع الفريق","Hours package via studio team"],reels_count:["عدد ريلز في جلسة واحدة","Reels per single session"],custom:["عرض سعر مخصص","Custom quotation"]}[intent][l==="ar"?0:1])}
function exact(o:Record<string,unknown>,keys:string[]){return Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k))}
export function parseSalesRequest(raw:unknown):SalesRequest|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const o=raw as Record<string,unknown>;
 if(o.locale!=="ar"&&o.locale!=="en")return null;
 if(o.kind==="faq"&&exact(o,["kind","locale","topic"])&&typeof o.topic==="string"&&customerTopics.includes(o.topic as CustomerTopic))return {kind:"faq",locale:o.locale,topic:o.topic as CustomerTopic};
 if(o.kind==="recommend"&&exact(o,["kind","locale","service","intent","quantity","budget"])&&typeof o.service==="string"&&salesServices.includes(o.service as SalesService)&&typeof o.intent==="string"&&intentsFor(o.service as SalesService).includes(o.intent as SalesIntent)&&typeof o.quantity==="number"&&Number.isInteger(o.quantity)&&o.quantity>=1&&o.quantity<=(o.intent==="session"?24:999)&&(o.budget===null||typeof o.budget==="number"&&Number.isSafeInteger(o.budget)&&o.budget>=1&&o.budget<=1_000_000))
  return {kind:"recommend",locale:o.locale,service:o.service as SalesService,intent:o.intent as SalesIntent,quantity:o.quantity,budget:o.budget as number|null};
 // Backwards-compatible question endpoint; never forward or persist raw text.
 if(exact(o,["locale","question"])){const p=parseAssistantInput(raw,"customer");if(p)return {kind:"faq",locale:p.locale,topic:p.topic as CustomerTopic}}
 return null;
}
export function requestTopic(input:SalesRequest):CustomerTopic{return input.kind==="faq"?input.topic:input.service}
export function serviceForCategory(key:string):SalesService|undefined{
 if(salesServices.includes(key as SalesService))return key as SalesService;
 if(/^(photo|photography)[-_][a-z0-9_-]+$/.test(key)||key==="photo")return "photography";
 if(/^(editing|edit)[-_][a-z0-9_-]+$/.test(key)||key==="edit")return "editing";
 return undefined;
}
export function permittedCategories(categories:PricingCategoryData[],control:Control,topic:CustomerTopic){
 return categories.filter(c=>{const service=serviceForCategory(c.key);return !!service&&allowedTopic(control,"customer",service)&&(topic==="catalog"||service===topic)});
}
export function validPublicPrice(n:number){return Number.isFinite(n)&&n>=0&&n<=1_000_000}
const textPrice=(price:number,l:Language)=>new Intl.NumberFormat(l==="ar"?"ar-EG":"en-EG",{maximumFractionDigits:2}).format(price)+tr(l," جنيه"," EGP");
export function customQuoteAction(input:RecommendationInput,number:string){
 const l=input.locale,unit=input.intent==="session"||input.intent==="hours_package"||input.service==="location"?tr(l,"ساعة","hours"):input.intent==="reels_count"?tr(l,"ريلز","reels"):tr(l,"عمل","deliverables");
 const msg=[tr(l,"مرحبًا VOCK، محتاج عرض سعر مخصص.","Hi VOCK, I'd like a custom quotation."),serviceLabel(input.service,l)+" · "+intentLabel(input.intent,l),input.quantity+" "+unit,...(input.budget===null?[]:[tr(l,"الميزانية: ","Budget: ")+textPrice(input.budget,l)])].join("\n");
 return hasStudioWhatsApp(number)?{label:tr(l,"راجع طلب عرض السعر على واتساب","Review quote request on WhatsApp"),href:toWhatsappLink(number,msg),external:true}:{label:tr(l,"فتح طلب عرض سعر","Open custom quote form"),href:localizedPublicPath("/pricing?service="+encodeURIComponent(input.service)+"#custom",l),external:false};
}
export function recommendSales(input:RecommendationInput,categories:PricingCategoryData[],offers:ContactPackage[],policy:DepositPolicyData,number:string,now=new Date()):SalesRecommendation{
 const l=input.locale,t=(a:string,b:string)=>tr(l,a,b);
 const matching=categories.filter(c=>serviceForCategory(c.key)===input.service);
 const keys=new Set(matching.map(c=>c.key));
 const quote=customQuoteAction(input,number);
 const base={kind:"recommend" as const,mode:"local" as const,service:input.service,intent:input.intent,quote,checkedAt:now.toISOString()};
 if(input.intent==="custom")return {...base,status:"custom",summary:t("جهّز طلبك للفريق. السعر والموعد يتأكدوا من الاستوديو؛ لم يُرسل أي طلب تلقائيًا.","Review your request with the studio team. Price and date require confirmation; nothing was sent automatically."),options:[]};
 const candidates:{qty:number;option:SalesOption}[]=[];
 if(input.intent==="session"){
  for(const c of matching)for(const tier of sessionTiers(c)){
   const query=packageQuery(c.id,tier.hours);
   if(!query||!validPublicPrice(tier.price)||tier.hours<input.quantity||input.service==="editing")continue;
   const localized=localizeCategory(c,l),deposit=depositFor(tier.price,c.key,policy);
   candidates.push({qty:tier.hours,option:{id:"session:"+tier.id,quantity:tier.hours,title:localized.label+" · "+sessionDuration(tier.hours,l),description:t("جلسة واحدة. اختار السيت وراجع التوافر والسعر قبل الحجز.","Single session. Choose a set and check availability and current price before booking."),price:tier.price,deposit,balance:Math.max(0,Math.round((tier.price-deposit)*100)/100),includes:localized.includes.slice(0,8),action:{kind:"book",label:t("اختار السيت والمواعيد","Choose set & times"),href:localizedPublicPath("/sets"+query,l),external:false}}});
  }
 }else{
  for(const o of offers){
   if(!keys.has(o.serviceKey)||!validPublicPrice(o.price)||!Number.isInteger(o.quantity)||o.quantity<1||o.quantity>999)continue;
   if(input.intent==="reels_count"&&(o.unit!=="reels"||o.quantity!==input.quantity)||input.intent==="hours_package"&&(o.unit!=="hours"||o.quantity<input.quantity))continue;
   const label=localizeCategory(matching.find(c=>c.key===o.serviceKey)!,l).label;
   const amount=o.unit==="reels"?o.quantity+t(" ريلز"," reels"):sessionDuration(o.quantity,l);
   const description=o.unit==="reels"?t("تصوير في جلسة واحدة","One shooting session")+(o.sessionHours?" · "+sessionDuration(o.sessionHours,l):""):o.validityDays?t("صلاحية الباقة: ","Package validity: ")+o.validityDays+t(" يوم"," days"):t("الصلاحية حسب الاتفاق مع الفريق","Validity by agreement with the studio team");
   const message=[t("مرحبًا VOCK، مهتم بالباقة التالية وأحتاج تأكيد التفاصيل.","Hi VOCK, I'm interested in the following package. Please confirm details."),label+" · "+amount,...(o.name?[o.name]:[]),textPrice(o.price,l)].join("\n");
   const contact=hasStudioWhatsApp(number);
   candidates.push({qty:o.quantity,option:{id:o.id,quantity:o.quantity,title:label+" · "+amount,description,price:o.price,deposit:null,balance:null,includes:[],action:{kind:"contact",label:contact?t("راجع الباقة مع الفريق على واتساب","Review package with team on WhatsApp"):t("فتح تفاصيل الباقة","Open package details"),href:contact?toWhatsappLink(number,message):localizedPublicPath("/pricing?service="+encodeURIComponent(o.serviceKey),l),external:contact}}});
  }
 }
 const eligible=candidates.filter(c=>input.budget===null||c.option.price<=input.budget);
 eligible.sort((a,b)=>a.qty-b.qty||a.option.price-b.option.price||a.option.id.localeCompare(b.option.id));
 const options=eligible.slice(0,3).map(c=>c.option);
 if(options.length)return {...base,status:"matched",summary:input.intent==="session"?t("دي أقرب الجلسات الحالية للمدة المطلوبة وفي حدود الميزانية إن حددتها. الأسعار والعربون هيتراجعوا وقت الحجز؛ ده مش تأكيد توافر.","These are the closest current sessions meeting your minimum duration and any budget you set. Prices and deposits are rechecked in booking; availability is not confirmed."):t("دي الباقات الحالية المطابقة لطلبك. الحجز والدفع مع الفريق فقط؛ راجع التفاصيل قبل إرسال الرسالة.","These are matching current packages. Booking and payment are through the team only; review details before sending your message."),options};
 const overBudget=candidates.length>0&&input.budget!==null;
 return {...base,status:overBudget?"over_budget":"no_match",summary:overBudget?t("مفيش اختيار حالي يحقق طلبك داخل الميزانية المحددة. مش هنغيّر السعر أو نرشح مدة أقل من المطلوب؛ ممكن تطلب عرض مخصص.","No current option meets your requirements within the specified budget. We won't change prices or suggest insufficient duration; request a custom quote."):t("مفيش باقة حالية مطابقة للطلب. الفريق يقدر يراجع طلب عرض سعر مخصص بدون وعد بسعر أو موعد.","No current package matches the request. The studio team can review a custom quote, without a promised price or date."),options:[]};
}
export function classifyFaq(question:string):CustomerTopic{return customerTopic(question)}

