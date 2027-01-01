import {managerTopics,type ManagerTopic,type Language} from "./ai-assistant-policy";
import {allowedTopic,type Control} from "./ai-foundation-policy";
export const managerModules=["bookings","finance","quotations","editing","marketing","health"] as const;
export type ManagerModule=typeof managerModules[number];
export type ManagerData={
 bookings:{reels30?:number;podcast30?:number;photo30?:number;location30?:number;editing30?:number;other30?:number;yesterdayCount?:number;priorWeekdayCount?:number;elapsedMonth?:number;priorElapsedMonth?:number;comparisonDays?:number;daysWithoutConfirmed?:number;todayCount:number;nextSevenCount:number;nextSevenHours:number;previousWeek:number;recentWeek:number;pendingReview:number;pendingDeposit:number;stalePending:number},
 finance:{monthSessions:number;monthValue:number;pastDueCount:number;pastDueAmount:number;bookingReceived:number;bookingRefunded:number;walletReceived:number;walletRefunded:number},
 quotations:{validOpen:number;expiring:number;expiredOpen:number;acceptedThisMonth:number},
 editing:{leadToday:number;leadLate:number;leadUnassigned:number;editToday:number;editLate:number;editUnassigned:number;rebookCandidates:number},
 marketing:{visits:number;opened:number;converted:number;priorVisits:number;priorConverted:number;assistantVisits:number;assistantResults:number;assistantBookingClicks:number;assistantQuoteClicks:number;assistantConfirmedVisits:number},
 health:{hits:number;operations:number;waAutomatic:number;waDelivered:number;waFailed:number;waUncertain:number;waReview:number;waEstimatedMicros:number;waLimitMicros:number}
};
export type ManagerMetric={label:string;value:string};
export type ManagerSection={module:ManagerModule;title:string;description:string;metrics:ManagerMetric[];href:string};
export type ManagerAlert={id:string;module:ManagerModule;severity:"urgent"|"today"|"watch";title:string;reason:string;action:string;href:string};
export type ManagerReport={topic:ManagerTopic;asOf:string;day:string;sections:ManagerSection[];alerts:ManagerAlert[];unavailable:ManagerModule[];mode:"local";modelCalls:0};
export type ManagerState=Partial<ManagerData>;
export const modulePaths:Record<ManagerModule,string>={bookings:"/admin?section=bookings",finance:"/admin?section=finance",quotations:"/admin/quotations",editing:"/admin?section=jobs",marketing:"/admin?section=conversions",health:"/admin?section=health"};
export function reportScopes(control:Control,topic:ManagerTopic):ManagerModule[]{
 if(!allowedTopic(control,"owner",topic))return [];
 return managerModules.filter(m=>allowedTopic(control,"owner",m)&&(topic==="overview"||topic===m));
}
export const moduleTitle=(m:ManagerTopic,l:Language)=>({
 overview:["الملخص التنفيذي","Executive overview"],bookings:["الحجوزات والمواعيد","Bookings"],finance:["التحصيل والمالية","Collections"],quotations:["عروض الأسعار","Quotations"],editing:["CRM والمونتاج","CRM & editing"],marketing:["التسويق والتحويلات","Marketing & conversions"],health:["الأعطال","System health"]
}[m][l==="ar"?0:1]);
export function rate(n:number,d:number){return d>0?100*n/d:null}
export const CONVERSION_MIN_SAMPLE=20;
export function comparisonEligible(current:number,previous:number){return current>=CONVERSION_MIN_SAMPLE&&previous>=CONVERSION_MIN_SAMPLE}
export function validManagerData(value:Record<string,number>){return Object.values(value).every(x=>typeof x==="number"&&Number.isFinite(x)&&x>=0)}
export function makeManagerReport(topic:ManagerTopic,l:Language,scopes:readonly ManagerModule[],data:ManagerState,asOf:Date,day:string):ManagerReport{
 const t=(a:string,b:string)=>l==="ar"?a:b;
 const fmt=new Intl.NumberFormat(l==="ar"?"ar-EG":"en-EG",{maximumFractionDigits:2});
 const n=(v:number)=>fmt.format(v);
 const money=(v:number)=>n(v)+t(" جنيه"," EGP");
 const pct=(v:number|null)=>v===null?t("لا توجد عينة","No sample"):n(v)+"%";
 const metric=(a:string,b:string,v:string|number):ManagerMetric=>({label:t(a,b),value:typeof v==="number"?n(v):v});
 const sections:ManagerSection[]=[],alerts:ManagerAlert[]=[],unavailable:ManagerModule[]=[];
 const section=(module:ManagerModule,description:string,metrics:ManagerMetric[])=>sections.push({module,title:moduleTitle(module,l),description,metrics,href:modulePaths[module]});
 const add=(module:ManagerModule,id:string,severity:ManagerAlert["severity"],title:string,reason:string,action:string,href?:string)=>alerts.push({id,module,severity,title,reason,action,href:href??modulePaths[module]});
 for(const m of scopes){
  if(!data[m]||!validManagerData(data[m]!)){unavailable.push(m);continue}
  if(m==="bookings"){
   const b=data.bookings!;
   section(m,t("الجلسات المؤكدة غير المؤرشفة فقط. الأسبوع المقارن آخر 7 أيام مكتملة مقابل الـ7 السابقة.","Confirmed, non-archived sessions only. Compare the last seven complete days with the preceding seven."),[
    metric("مؤكد اليوم","Confirmed today",b.todayCount),metric("مؤكد من اليوم لـ7 أيام","Confirmed over next 7 days",b.nextSevenCount),metric("ساعات الفترة القادمة","Upcoming confirmed hours",b.nextSevenHours),metric("آخر 7 أيام مكتملة","Last 7 complete days",b.recentWeek),metric("الأسبوع السابق","Previous 7 days",b.previousWeek),metric("طلبات مراجعة من اليوم","Pending review (upcoming)",b.pendingReview),metric("عربون منتظر من اليوم","Pending deposit (upcoming)",b.pendingDeposit),metric("طلبات بتاريخ سابق","Past-date pending requests",b.stalePending)
   ]);
   const metrics=sections[sections.length-1].metrics;
   const mix=serviceMix(b,l);
   if(mix)metrics.push(metric("جلسات مؤكدة حسب الخدمة · آخر ٣٠ يوم مكتمل","Confirmed sessions by service · last 30 complete days",mix));
   if(b.yesterdayCount!=null&&b.priorWeekdayCount!=null)metrics.push(metric("أمس مقابل نفس اليوم الأسبوع الماضي","Yesterday vs same weekday last week",n(b.yesterdayCount)+" / "+n(b.priorWeekdayCount)));
   if(b.comparisonDays&&b.elapsedMonth!=null&&b.priorElapsedMonth!=null){
    metrics.push(metric("أول "+n(b.comparisonDays)+" يوم مكتمل من الشهر مقابل السابق","First "+n(b.comparisonDays)+" complete days vs prior month",n(b.elapsedMonth)+" / "+n(b.priorElapsedMonth)));
    if(b.comparisonDays>=7&&b.priorElapsedMonth>=10&&b.elapsedMonth<b.priorElapsedMonth*.75)
     add(m,"monthly-slowdown","watch",t("تراجع الجلسات الشهرية","Monthly session decline"),t(n(b.elapsedMonth)+" مقابل "+n(b.priorElapsedMonth)+" في أول "+n(b.comparisonDays)+" يوم من الشهرين.",n(b.elapsedMonth)+" vs "+n(b.priorElapsedMonth)+" in the first "+n(b.comparisonDays)+" days of each month."),t("راجع طلبات الحجز المعلقة قبل تعديل الأسعار","Review pending requests before changing prices"));
   }
   if(b.daysWithoutConfirmed!=null&&b.daysWithoutConfirmed<=7){
    metrics.push(metric("أيام بلا جلسات مؤكدة خلال أسبوع من اليوم","Days without confirmed sessions in next 7 days",b.daysWithoutConfirmed));
    if(b.daysWithoutConfirmed>=3)add(m,"schedule-review","watch",t("راجع فرص ملء الجدول","Review schedule gaps"),t(n(b.daysWithoutConfirmed)+" أيام بلا جلسات مؤكدة من السبعة القادمة. التوافر غير مضمون.",n(b.daysWithoutConfirmed)+" of the next seven days have no confirmed sessions. Availability is unverified."),t("راجع الإغلاقات ومواعيد السيتات قبل عرض أي موعد","Check closures and set calendars before offering times"));
   }
   if(b.pendingReview>0)add(m,"booking-review","today",t("راجع طلبات التأكيد","Review confirmation requests"),t(n(b.pendingReview)+" طلب مراجعة بتاريخ اليوم أو بعده.",n(b.pendingReview)+" requests awaiting review, dated today or later."),t("فتح الطلبات لتدقيقها يدويًا","Review requests manually"),"/admin?section=bookings&task=review");
   if(b.pendingDeposit>0)add(m,"booking-deposit","today",t("تابع العربون المعلق","Follow up pending deposits"),t(n(b.pendingDeposit)+" طلب لم يصل لتأكيد الحجز.",n(b.pendingDeposit)+" requests are not yet confirmed."),t("راجع حالة العربون","Review deposit queue"),"/admin?section=bookings&task=deposit");
   if(b.stalePending>0)add(m,"booking-stale","watch",t("طلبات قديمة تحتاج مراجعة","Past-date pending requests"),t(n(b.stalePending)+" طلب بتاريخ سابق ما زال معلقًا.",n(b.stalePending)+" past-date requests remain pending."),t("راجع الحالة؛ لا تلغِ تلقائيًا","Review status; do not cancel automatically"));
   if(b.previousWeek>=5&&b.recentWeek<b.previousWeek*0.75)add(m,"booking-trend","watch",t("انخفاض في عدد الجلسات المسجلة","Fewer confirmed sessions"),t("آخر 7 أيام: "+n(b.recentWeek)+" مقابل "+n(b.previousWeek)+". المقارنة ليست توقعًا.",n(b.recentWeek)+" vs "+n(b.previousWeek)+" sessions. This is not a forecast."),t("راجع التقويم والطلب","Review calendar and demand"),"/admin?section=agenda");
  }else if(m==="finance"){
   const f=data.finance!,cash=f.bookingReceived+f.walletReceived-f.bookingRefunded-f.walletRefunded;
   section(m,t("قيمة جلسات الشهر تشمل المستقبل وليست ربحًا. التحصيل حسب تاريخ حركة الدفع منذ بداية شهر القاهرة، حتى لو الحجز ألغي. المتبقي للجلسات السابقة المؤكدة دون حجوزات رصيد الساعات.","Session value includes future sessions and is not profit. Cash uses transaction dates since the Cairo month began, including cancelled bookings. Past-session balances exclude hours-credit redemptions."),[
    metric("جلسات مؤكدة هذا الشهر","Confirmed sessions this month",f.monthSessions),metric("قيمة جلسات الشهر","Session value this month",money(f.monthValue)),metric("تحصيل حجوزات مسجل","Recorded booking receipts",money(f.bookingReceived)),metric("تحصيل باقات ساعات مسجل","Recorded wallet receipts",money(f.walletReceived)),metric("مرتجعات الحجوزات","Booking refunds",money(f.bookingRefunded)),metric("مرتجعات الباقات","Wallet refunds",money(f.walletRefunded)),metric("صافي حركة التحصيل هذا الشهر","Net recorded cash this month",money(cash)),metric("متبقي لجلسات سابقة","Balance on past sessions",money(f.pastDueAmount)),metric("عدد الجلسات ذات المتبقي","Past sessions with balance",f.pastDueCount)
   ]);
   if(f.pastDueCount>0)add(m,"past-balances","urgent",t("راجع الأرصدة غير المسجلة للجلسات السابقة","Review past-session balances"),t(n(f.pastDueCount)+" جلسة بقيمة متبقية "+money(f.pastDueAmount)+" حسب السجل؛ تحقق من التحصيل قبل مخاطبة العميل.",n(f.pastDueCount)+" sessions show "+money(f.pastDueAmount)+" remaining in the ledger; verify records before contacting clients."),t("راجع التحصيل والمتبقي","Review collections and balances"),"/admin?section=finance&task=unpaid");
   if(f.bookingRefunded+f.walletRefunded>0)add(m,"refund-review","watch",t("حركات استرجاع مسجلة هذا الشهر","Recorded refunds this month"),t(money(f.bookingRefunded+f.walletRefunded)+" رد مبالغ (ليست خسارة محسوبة).",money(f.bookingRefunded+f.walletRefunded)+" recorded refunds (not a calculated loss)."),t("راجع السجل المالي","Review finance ledger"));
  }else if(m==="quotations"){
   const q=data.quotations!;
   section(m,t("العروض غير المؤرشفة فقط؛ قبول عرض لا يعني تحصيل المبلغ أو تنفيذ الحجز.","Non-archived quotations only. An acceptance does not imply payment or booking confirmation."),[
    metric("عروض مفتوحة سارية","Open valid quotations",q.validOpen),metric("تنتهي خلال 72 ساعة","Expiring within 72 hours",q.expiring),metric("منتهية ولم تُغلق","Expired open quotations",q.expiredOpen),metric("مقبولة خلال الشهر","Accepted this month",q.acceptedThisMonth)
   ]);
   if(q.expiring>0)add(m,"quote-expiry","today",t("عروض تنتهي قريبًا","Quotations expiring soon"),t(n(q.expiring)+" عرض ينتهي خلال 72 ساعة.",n(q.expiring)+" quotations expire within 72 hours."),t("تابعها يدويًا قبل الانتهاء","Follow up manually before expiry"));
   if(q.expiredOpen>0)add(m,"quote-expired","watch",t("عروض منتهية ما زالت مفتوحة","Expired quotations remain open"),t(n(q.expiredOpen)+" عرض منتهي بحاجة لمراجعة.",n(q.expiredOpen)+" expired quotations need review."),t("راجع وضع العروض","Review quotation statuses"));
  }else if(m==="editing"){
   const e=data.editing!;
   section(m,t("متابعات CRM بتاريخ محدد وتسليمات للحجوزات المؤكدة غير المؤرشفة فقط. العبء المسجل ليس تقييمًا لأداء موظف بعينه.","Dated CRM follow-ups and confirmed non-archived booking deliveries only. Recorded workload is not an individual employee performance rating."),[
    metric("متابعات اليوم","CRM follow-ups today",e.leadToday),metric("متابعات متأخرة","Overdue CRM follow-ups",e.leadLate),metric("متابعات مستحقة بدون مسؤول مسجل","Due follow-ups without recorded owner",e.leadUnassigned),metric("تسليمات اليوم","Editing due today",e.editToday),metric("تسليمات متأخرة","Overdue editing deliveries",e.editLate),metric("تسليمات مفتوحة بدون مونتير مسجل","Open editing without recorded editor",e.editUnassigned),metric("فرص إعادة الحجز","Repeat-booking candidates",e.rebookCandidates)
   ]);
   if(e.editLate>0)add(m,"editing-late","urgent",t("تسليمات مونتاج متأخرة","Overdue editing deliveries"),t(n(e.editLate)+" تسليم تجاوز تاريخ الاستحقاق المسجل ولم يصل لمرحلة التسليم.",n(e.editLate)+" deliveries are past their recorded due date and not marked delivered."),t("راجع الأولوية مع فريق المونتاج","Review priority with the editing team"),"/admin?section=jobs&task=due");
   else if(e.editToday>0)add(m,"editing-today","today",t("تسليمات مستحقة اليوم","Editing deliveries due today"),t(n(e.editToday)+" تسليم مستحق اليوم.",n(e.editToday)+" deliveries are due today."),t("راجع خطة التسليم","Review delivery plan"),"/admin?section=jobs&task=due");
   if(e.leadLate+e.leadToday>0)add(m,"crm-follow","today",t("تابع العملاء المستحقين","Review due client follow-ups"),t(n(e.leadLate)+" متأخر و"+n(e.leadToday)+" مستحق اليوم.",n(e.leadLate)+" overdue and "+n(e.leadToday)+" due today."),t("فتح قائمة المتابعة","Open the follow-up queue"),"/admin?section=crm&task=follow");
   if(e.rebookCandidates>0)add(m,"crm-repeat","watch",t("فرص إعادة الحجز","Repeat-booking opportunities"),t(n(e.rebookCandidates)+" عميل لديه جلسة مؤكدة خلال 90 يومًا الماضية ولا يوجد حجز مؤكد له من اليوم فصاعدًا. الرقم فرصة مراجعة لا موافقة على التواصل.",n(e.rebookCandidates)+" clients had a confirmed session in the past 90 days and no confirmed booking from today. This is a review opportunity, not contact consent."),t("راجع CRM وموافقة العميل","Review CRM and customer consent"),"/admin?section=crm");
   if(e.leadUnassigned+e.editUnassigned>0)add(m,"work-assignment","watch",t("مهام بلا مسؤول مسجل","Tasks without recorded assignee"),t(n(e.leadUnassigned)+" متابعة مستحقة و"+n(e.editUnassigned)+" مهمة مونتاج مفتوحة دون مسؤول مسجل.",n(e.leadUnassigned)+" due follow-ups and "+n(e.editUnassigned)+" open editing tasks without a recorded assignee."),t("راجع توزيع المهام","Review work assignment"));
  }else if(m==="marketing"){
   const v=data.marketing!,conversion=rate(v.converted,v.visits),prior=rate(v.priorConverted,v.priorVisits),enough=comparisonEligible(v.visits,v.priorVisits);
   section(m,t("الزيارات بموافقة التتبع فقط، وحجوزات مرتبطة بهذه الزيارات وما زالت مؤكدة. النقر للتواصل أو عرض سعر ليس رسالة مرسلة. ارتباط الحجز بزيارة المساعد لا يثبت أنه سبب الحجز. المقارنة وصفية وليست دليلًا على سبب التغيير.","Consenting visits only, with linked bookings that are still confirmed. Assistant contact or quote clicks are not sent messages; linked confirmed bookings do not prove the assistant caused a booking. Comparisons are descriptive, not causal."),[
    metric("زيارات آخر 30 يوم","Consenting visits – 30 days",v.visits),metric("زيارات فتحت الحجز","Opened booking",v.opened),metric("زيارات مرتبطة بحجز مؤكد","Visits linked to confirmed booking",v.converted),metric("نسبة الزيارات المرتبطة بحجز مؤكد","Confirmed-booking linked visit rate",pct(conversion)),metric("زيارات الـ30 يوم السابقة","Previous 30-day visits",v.priorVisits),metric("نسبة الفترة السابقة","Previous linked visit rate",pct(prior)),
    metric("زارت مساعد المبيعات","Sales assistant visited",v.assistantVisits),metric("استلمت نتيجة ترشيح","Guided request completed",v.assistantResults),metric("نقر الحجز من المساعد","Assistant booking clicks",v.assistantBookingClicks),metric("نقر التواصل أو عرض سعر","Assistant team contact / quote clicks",v.assistantQuoteClicks),metric("زيارة المساعد مع حجز مؤكد","Assistant visits with confirmed booking",v.assistantConfirmedVisits)
   ]);
   if(!enough)add(m,"tracking-sample","watch",t("العينة غير كافية للحكم على التحويل","Limited conversion sample"),t("نحتاج 20 زيارة موافقًا عليها على الأقل في كل فترة قبل تنبيه المقارنة. هذا الحد ليس اختبار دلالة إحصائية.","At least 20 consenting visits in each window are needed before a comparison alert. This threshold is not a statistical significance test."),t("راجع التتبع والبيانات","Review tracking and data"));
   else if(conversion!==null&&prior!==null&&prior-conversion>=5)add(m,"conversion-drop","watch",t("انخفاض نسبة الزيارات المرتبطة بحجز مؤكد","Lower confirmed-booking linked visit rate"),t(n(prior-conversion)+" نقطة مئوية أقل من الفترة السابقة؛ تحقق من مصادر الزيارات ومسار الحجز.",n(prior-conversion)+" percentage points below the prior window; review traffic sources and booking funnel."),t("راجع التحليلات","Review website analytics"));
  }else if(m==="health"){
   const h=data.health!;
   section(m,t("عدد الأحداث في سجلات الحوادث المحدثة آخر 24 ساعة؛ الصفر لا يثبت غياب الأعطال.","Hits in incident buckets updated in the last 24 hours; zero does not prove there were no failures."),[
    metric("أحداث مرصودة","Recorded incident hits",h.hits),metric("عمليات تأثرت في السجل","Operations represented in logs",h.operations),
    metric("تأكيد واتساب حسب الإعدادات","WhatsApp confirmation configured",h.waAutomatic?t("مفعّل","Enabled"):t("متوقف في هذه البيئة","Off in this environment")),
    metric("تأكيدات تم تسليمها/قراءتها هذا الشهر","Confirmations delivered/read this month",h.waDelivered),
    metric("تأكيدات فاشلة/مرفوضة هذا الشهر","Failed/rejected confirmations this month",h.waFailed),
    metric("نتائج تأكيد غير محسومة","Uncertain confirmations",h.waUncertain),
    metric("طلبات واتساب تحتاج مراجعة","WhatsApp jobs for review",h.waReview),
    metric("تكلفة واتساب المقدرة · تشمل الاختبارات","Estimated WhatsApp cost · includes tests","USD "+(h.waEstimatedMicros/1000000).toFixed(4)),
    metric("السقف التقديري لواتساب","Estimated WhatsApp limit",h.waLimitMicros?"USD "+(h.waLimitMicros/1000000).toFixed(2):t("غير مهيأ","Not configured"))
   ]);
   if(h.waFailed+h.waUncertain+h.waReview>0)add(m,"whatsapp-review","urgent",t("تأكيدات واتساب تحتاج مراجعة","WhatsApp confirmations need review"),t(n(h.waFailed)+" فشل/رفض و"+n(h.waUncertain)+" نتيجة غير محسومة هذا الشهر و"+n(h.waReview)+" طلب مراجعة. لا تعِد إرسال نتيجة غير محسومة.",n(h.waFailed)+" failed/rejected and "+n(h.waUncertain)+" uncertain confirmations this month; "+n(h.waReview)+" jobs for review. Do not resend uncertain results."),t("راجع سجل واتساب","Review WhatsApp ledger"),"/admin/whatsapp");
   if(h.waLimitMicros>0&&h.waEstimatedMicros>=h.waLimitMicros*.8)add(m,"whatsapp-budget","watch",t("ميزانية واتساب قريبة من السقف","WhatsApp estimate near limit"),t("وصل الاستخدام التقديري إلى 80% من السقف أو أكثر؛ ليس فاتورة Meta الفعلية.","Estimated usage reached at least 80% of the limit; this is not Meta's actual invoice."),t("مراجعة التكلفة","Review cost"),"/admin/whatsapp");
   if(h.hits>0)add(m,"health-review","urgent",t("راجع الأعطال المرصودة","Review recorded incidents"),t(n(h.hits)+" حدث مسجل في "+n(h.operations)+" عملية. لا يمكن استنتاج السبب من العدد وحده.",n(h.hits)+" logged hits across "+n(h.operations)+" operations. Counts alone cannot establish the cause."),t("فتح سجل الأعطال","Open system health"));
  }
 }
 const rank={urgent:0,today:1,watch:2};
 alerts.sort((a,b)=>rank[a.severity]-rank[b.severity]||a.id.localeCompare(b.id));
 return {topic,asOf:asOf.toISOString(),day,sections,alerts,unavailable,mode:"local",modelCalls:0};
}

export async function loadScopedManagerData<P>(scopes:readonly ManagerModule[],period:P,readers:{[K in ManagerModule]:(p:P)=>Promise<ManagerData[K]>}):Promise<ManagerState>{
 const result:ManagerState={};
 const values=await Promise.allSettled(scopes.map(m=>readers[m](period)));
 for(let i=0;i<scopes.length;i++){const v=values[i];if(v.status==="fulfilled"&&v.value)Object.assign(result,{[scopes[i]]:v.value})}
 return result;
}


export function serviceMix(b:ManagerData["bookings"],l:Language){
 const values=[b.reels30,b.podcast30,b.photo30,b.location30,b.editing30,b.other30];
 if(values.some(x=>x==null||!Number.isSafeInteger(x)||x<0))return "";
 const names=l==="ar"?["ريلز","بودكاست","فوتوغرافي","لوكيشن","مونتاج","غير مصنف"]:["Reels","Podcast","Photography","Location","Editing","Unclassified"];
 return values.map((v,i)=>({v:v!,name:names[i]})).filter(x=>x.v>0).sort((a,b)=>b.v-a.v).map(x=>x.name+" "+new Intl.NumberFormat(l==="ar"?"ar-EG":"en-EG").format(x.v)).join(l==="ar"?"، ":", ")||(l==="ar"?"لا توجد جلسات مؤكدة":"No confirmed sessions");
}
