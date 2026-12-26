import {prisma} from "./prisma";
import {getContactSettings} from "./settings";
import {getDepositPolicy} from "./deposit-policy";
import {readContactPackages} from "./contact-package-catalog";
import {studioToday,dateRange} from "./booking-rules";
import {isHoursPackage} from "./types";
import type {CustomerTopic,Language,ManagerTopic} from "./ai-assistant-policy";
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
export async function managerSnapshot(){
 const day=studioToday(),today=dateRange(day),start=dateRange(day.slice(0,7)+"-01").gte,end=new Date(Date.UTC(+day.slice(0,4),+day.slice(5,7),1));
 const since=new Date(Date.now()-30*86400000),confirmed={status:"confirmed",archivedAt:null,date:{gte:start,lt:end}};
 const [todayCount,review,deposit,booked,ledger,leads,edits,quoteOpen,quoteAccepted,incidents,visits,opened,linked]=await Promise.all([
  prisma.booking.count({where:{status:"confirmed",archivedAt:null,date:today}}),
  prisma.booking.count({where:{status:"pending_verification",archivedAt:null}}),
  prisma.booking.count({where:{status:"pending_deposit",archivedAt:null}}),
  prisma.booking.aggregate({where:confirmed,_sum:{price:true,tierHours:true},_count:{_all:true}}),
  prisma.bookingPayment.groupBy({by:["kind"],where:{booking:confirmed,kind:{in:["payment","refund"]}},_sum:{amountCents:true}}),
  prisma.studioLead.count({where:{follow:{gt:"",lte:day}}}),
  prisma.$queryRaw<{n:number}[]>`SELECT count(*)::int n FROM public."StudioEdit" e JOIN public."Booking" b ON b.id=e.booking WHERE b.status='confirmed' AND b."archivedAt" IS NULL AND e.stage<>'delivered' AND e.due>'' AND e.due<=${day}`,
  prisma.quotation.count({where:{archivedAt:null,status:{in:["sent","viewed"]},expiresAt:{gte:new Date()}}}),
  prisma.quotation.count({where:{archivedAt:null,status:"accepted",acceptedAt:{gte:start,lt:end}}}),
  prisma.studioIncident.aggregate({where:{lastSeen:{gte:new Date(Date.now()-24*3600000)}},_sum:{hits:true}}),
  prisma.conversionVisit.count({where:{createdAt:{gte:since}}}),
  prisma.conversionVisit.count({where:{createdAt:{gte:since},openedBooking:true}}),
  prisma.$queryRaw<{n:number}[]>`SELECT count(DISTINCT v.id)::int n FROM public."ConversionVisit" v JOIN public."ConversionBooking" x ON x."visitId"=v.id JOIN public."Booking" b ON b.id=x."bookingId" WHERE v."createdAt">=${since} AND b.status='confirmed' AND b."archivedAt" IS NULL`
 ]);
 const net=ledger.reduce((s,r)=>s+(r.kind==="payment"?1:-1)*(r._sum.amountCents??0),0)/100;
 return {todayCount,review,deposit,monthBookings:booked._count._all,monthBooked:booked._sum.price??0,monthHours:booked._sum.tierHours??0,monthRecorded:net,leads,edits:edits[0]?.n??0,quoteOpen,quoteAccepted,incidents:incidents._sum.hits??0,visits,opened,converted:linked[0]?.n??0};
}
export type ManagerSnapshot=Awaited<ReturnType<typeof managerSnapshot>>;
export function managerAnswer(topic:ManagerTopic,l:Language,s:ManagerSnapshot):Answer{
 const t=(a:string,b:string)=>choose(l,a,b);
 const f=(a:string,b:string,v:number,financial=false):Fact=>({label:t(a,b),value:financial?money(v,l):count(v)});
 const link=(a:string,b:string,href:string)=>({label:t(a,b),href});
 const bookings=[f("حجوزات مؤكدة اليوم","Confirmed today",s.todayCount),f("بانتظار مراجعة","Pending review",s.review),f("بانتظار عربون","Pending deposit",s.deposit)];
 const finance=[f("حجوزات مؤكدة لشهر الجلسة","Confirmed sessions this month",s.monthBookings),f("قيمة الحجز للشهر (ليست ربحًا)","Booked value for session month",s.monthBooked,true),f("صافي المدفوعات المسجلة لهذه الجلسات","Net recorded payments for those sessions",s.monthRecorded,true),f("ساعات مؤكدة","Confirmed hours",s.monthHours)];
 const quotes=[f("عروض مرسلة/شوهدت ولم تنته","Open valid quotations",s.quoteOpen),f("عروض مقبولة خلال الشهر","Accepted this month",s.quoteAccepted)];
 const edits=[f("متابعات CRM مستحقة","Due CRM follow-ups",s.leads),f("تسليمات مونتاج مستحقة","Due editing deliveries",s.edits)];
 const marketing=[f("زيارات بموافقة التتبع – 30 يوم","Consenting visits – 30 days",s.visits),f("فتح الحجز","Opened booking",s.opened),f("زيارات مرتبطة بحجز مؤكد","Visits linked to confirmed booking",s.converted)];
 const health=[f("حوادث مرصودة آخر 24 ساعة","Recorded incidents last 24h",s.incidents)];
 switch(topic){
  case "bookings":return {summary:t("راجع الطلبات والعربون أولًا. لا يتم تأكيد الحجز من هذا المساعد.","Review pending requests and deposits first. This assistant cannot confirm bookings."),facts:bookings,actions:[link("الحجوزات","Bookings","/admin?section=bookings"),link("التقويم","Calendar","/admin?section=agenda")]};
  case "finance":return {summary:t("قارن قيمة الجلسات المؤكدة بصافي المدفوعات المسجلة؛ الأرقام لا تمثل الأرباح أو كل أرصدة الباقات.","Compare confirmed session value with recorded net payments; this is not profit or all package balances."),facts:finance,actions:[link("المالية","Finance","/admin?section=finance"),link("التقارير","Reports","/admin?section=reports")]};
  case "quotations":return {summary:t("تابع العروض المفتوحة يدويًا قبل انتهاء صلاحيتها.","Follow up open quotations manually before expiry."),facts:quotes,actions:[link("عروض الأسعار","Quotations","/admin/quotations")]};
  case "editing":return {summary:t("راجع المتابعات والتسليمات المستحقة وحدد الأولويات للفريق.","Review due follow-ups and editing deliveries and assign priorities manually."),facts:edits,actions:[link("CRM","CRM","/admin?section=crm"),link("المونتاج","Editing","/admin?section=jobs")]};
  case "marketing":return {summary:t("هذه أرقام الزوار الموافقين على التتبع فقط؛ لا تعتبر كل الزيارات أو كل المبيعات.","These metrics cover consenting visitors only, not all visits or sales."),facts:marketing,actions:[link("تحليلات الموقع","Website analytics","/admin?section=conversions")]};
  case "health":return {summary:t("العدد يخص الحوادث التي سجلها النظام، ولا يضمن غياب كل الأعطال.","This counts recorded incidents; zero does not prove that no failures occurred."),facts:health,actions:[link("رصد الأعطال","System health","/admin?section=health")]};
  default:return {summary:t("ملخص تشغيلي للمالك: راجع المراجعات والعربون والمتابعات والتسليمات قبل اتخاذ القرار.","Owner operational overview: review pending bookings, deposits, follow-ups and deliveries before deciding."),facts:[...bookings,...finance,...quotes,...edits,...marketing,...health],actions:[link("التقارير التنفيذية","Executive reports","/admin?section=reports"),link("رصد الأعطال","System health","/admin?section=health")]};
 }
}
