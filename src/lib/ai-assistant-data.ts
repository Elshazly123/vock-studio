import {prisma} from "./prisma";
import {getContactSettings} from "./settings";
import {getDepositPolicy} from "./deposit-policy";
import {readContactPackages} from "./contact-package-catalog";
import {isHoursPackage} from "./types";
import type {CustomerTopic,Language} from "./ai-assistant-policy";
export type Fact={label:string;value:string};
export type Action={label:string;href:string};
export type Answer={summary:string;facts:Fact[];actions:Action[]};
const choose=(l:Language,a:string,b:string)=>l==="ar"?a:b;
const money=(n:number,l:Language)=>new Intl.NumberFormat(l==="ar"?"ar-EG":"en-EG",{maximumFractionDigits:2}).format(n)+choose(l," جنيه"," EGP");
const count=(n:number)=>String(n);
function publicPath(l:Language,path:string){return l==="ar"?"/ar"+path:path}
export async function customerAnswer(topic:CustomerTopic,l:Language):Promise<Answer>{
 const t=(a:string,b:string)=>choose(l,a,b);
 const actions:Action[]=[{label:t("الأسعار والباقات","Pricing & packages"),href:publicPath(l,"/pricing")},{label:t("اختيار لوكيشن والحجز","Choose a set & book"),href:publicPath(l,"/sets")}];
 const facts:Fact[]=[];
 if(topic==="contact"){const settings=await getContactSettings();facts.push({label:t("عنوان الاستوديو","Studio address"),value:settings.address});return {summary:t("تواصل مع فريق VOCK من زر واتساب بالموقع أو اختار خدمة من الكتالوج.","Contact the VOCK team from the website's WhatsApp button or select a service."),facts,actions}}
 if(topic==="policy"){const p=await getDepositPolicy();facts.push({label:t("العربون الأساسي","Standard deposit"),value:p.standardPercent+"%"},{label:t("عربون اللوكيشن أقل من الحد","Location deposit below threshold"),value:p.lowLocationPercent+"% · "+money(p.locationThreshold,l)});return {summary:t("قيمة العربون النهائية وسياسة الإلغاء تظهر قبل تأكيد طلب الحجز. لا ترسل أي بيانات دفع في المحادثة.","Your final deposit and cancellation terms appear before confirmation. Never enter payment details in this chat."),facts,actions:[...actions,{label:t("السياسة","Policy"),href:publicPath(l,"/policy")} ]}}
 if(topic==="booking")return {summary:t("اختار الخدمة والباقة واللوكيشن ثم التاريخ والوقت. التوافر الحقيقي والحجز المؤكد من شاشة الحجز فقط.","Select the package and set, then a date and time. Real availability and confirmation are handled only in the booking flow."),facts,actions};
 const cats=await prisma.pricingCategory.findMany({where:{isActive:true},orderBy:{sortOrder:"asc"},select:{key:true,label:true,labelEn:true,tiers:{orderBy:{hours:"asc"},select:{hours:true,price:true}}},take:20});
 const match=topic==="catalog"?cats:cats.filter(c=>topic==="photography"?/photo/i.test(c.key):topic==="editing"?/edit/i.test(c.key):c.key===topic);
 const keys=new Set(match.map(c=>c.key));const offers=(await readContactPackages(prisma)).filter(o=>keys.has(o.serviceKey));
 for(const c of match){const label=l==="ar"?c.label:c.labelEn||c.label;for(const p of c.tiers.filter(p=>!isHoursPackage(c.key,p.hours)).slice(0,6))facts.push({label:label+" · "+p.hours+t(" ساعة"," h"),value:money(p.price,l)})}
 for(const o of offers.slice(0,8))facts.push({label:(o.name||o.serviceKey)+" · "+o.quantity+(o.unit==="reels"?t(" ريل"," reels"):t(" ساعة"," h")),value:money(o.price,l)});
 return {summary:facts.length?t("دي الأسعار الحالية من الكتالوج. الباقات الخاصة وتفاصيل الخدمة تتأكد مع فريق الاستوديو، والحجز من الصفحة المخصصة.","These are current catalogue prices. Confirm custom packages and service details with the studio; use the booking page to book."):t("الخدمة تحتاج عرض سعر مخصص أو تأكيد من الفريق. ابعت استفسارك من زر واتساب بالموقع.","This service needs a custom quotation or team confirmation. Contact the studio using the website's WhatsApp button."),facts:facts.slice(0,18),actions}
}
