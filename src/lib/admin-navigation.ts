import type {SessionPayload} from "./auth";
import {managerReportAllowed} from "./ai-assistant-policy";
import {canManageSeasons} from "./seasonal-campaign";
export type AdminSection = "overview"|"bookings"|"agenda"|"availability"|"waitlist"|"crm"|"quotations"|"whatsapp"|"jobs"|"finance"|"hours"|"pricing"|"deposit"|"coupons"|"sets"|"portfolio"|"links"|"hero"|"seasons"|"stories"|"settings"|"conversions"|"team"|"account"|"health"|"reports"|"activity"|"ai"|"bulbul";
export type AdminDestination = {id:AdminSection;ar:string;en:string;show:boolean;href?:string};
export function adminNavigation(u:SessionPayload) {
 const ops=u.canBookings,owner=u.isOwner;
 const group=(ar:string,en:string,items:AdminDestination[])=>({ar,en,items:items.filter(x=>x.show)});
 return [
 group("مساحة العمل","Workspace",[
 {id:"overview",ar:"نظرة عامة",en:"Overview",show:true},
 {id:"bookings",ar:"الحجوزات",en:"Bookings",show:ops},
 {id:"agenda",ar:"التقويم",en:"Calendar",show:ops},
 {id:"availability",ar:"إدارة الإتاحة",en:"Availability",show:ops},
 {id:"waitlist",ar:"قائمة الانتظار",en:"Waitlist",show:ops},
 ]),
 group("العملاء والتشغيل","Clients & operations",[
 {id:"crm",ar:"العملاء والمتابعات",en:"Clients & follow-ups",show:ops},
 {id:"quotations",ar:"عروض الأسعار",en:"Quotations",show:owner||u.canQuotations,href:"/admin/quotations"},
 {id:"whatsapp",ar:"رسائل واتساب",en:"WhatsApp messages",show:owner||ops||u.canQuotations,href:"/admin/whatsapp"},
 {id:"jobs",ar:"المونتاج والتسليمات",en:"Editing & delivery",show:ops},
 ]),
 group("المالية والأسعار","Finance & pricing",[
 {id:"finance",ar:"ملخص الحجوزات والتحصيل",en:"Bookings & collections",show:ops},
 {id:"hours",ar:"رصيد الساعات",en:"Hours balance",show:ops},
 {id:"pricing",ar:"الخدمات والأسعار",en:"Services & pricing",show:u.canPricing},
 {id:"deposit",ar:"العربون وسياسة الإلغاء",en:"Deposit & cancellation",show:owner||u.canPricing},
 {id:"coupons",ar:"الكوبونات",en:"Coupons",show:u.canPricing},
 ]),
 group("إدارة الموقع","Website content",[
 {id:"sets",ar:"السيتات والصور",en:"Sets & photos",show:u.canSets},
 {id:"portfolio",ar:"معرض الأعمال",en:"Portfolio",show:owner||u.canPortfolio},
 {id:"links",ar:"ربط الأعمال بالسيتات",en:"Project sets",show:owner||u.canPortfolio},
 {id:"hero",ar:"واجهة الموقع",en:"Homepage hero",show:u.canSettings},
 {id:"seasons",ar:"المناسبات الموسمية",en:"Seasonal campaigns",show:canManageSeasons(u),href:"/admin/seasons"},
 {id:"stories",ar:"التقييمات والكواليس",en:"Reviews & stories",show:owner||u.canSettings},
 {id:"settings",ar:"إعدادات الموقع",en:"Website settings",show:u.canSettings},
 ]),
 group("الإدارة والتقارير","Administration & reports",[
 {id:"bulbul",ar:"مهام بلبل",en:"Bulbul work",show:owner||ops||u.canQuotations,href:"/admin/bulbul"},
 {id:"ai",ar:"بلبل | مدير الاستوديو",en:"Bulbul | Studio Manager",show:managerReportAllowed(u),href:"/admin/ai"},
 {id:"reports",ar:"التقارير التنفيذية",en:"Executive reports",show:owner&&ops},
 {id:"activity",ar:"سجل نشاط الإدارة",en:"Activity log",show:owner},
 {id:"conversions",ar:"تحليلات الموقع",en:"Website analytics",show:owner},
 {id:"team",ar:"الفريق والصلاحيات",en:"Team & permissions",show:u.canTeam},
 {id:"health",ar:"حالة النظام والأعطال",en:"System health",show:owner},
 {id:"account",ar:"أمان الحساب",en:"Account security",show:true,href:"/admin/account"},
 ]),
 ].filter(g=>g.items.length);
}
export function dashboardSection(user:SessionPayload,value?:string) {
 const match=adminNavigation(user).flatMap(g=>g.items).find(x=>x.id===value&&!x.href);
 return match?.id??"overview";
}


