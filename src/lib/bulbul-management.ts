import {serviceMix} from "./studio-manager-policy";
import type {ChatInput} from "./chat-policy";
import type {ConversationReply} from "./bulbul-personality";
import type {ManagerModule,ManagerReport,ManagerState} from "./studio-manager-policy";
import {goalModule,type GoalView} from "./bulbul-core-policy";
import {lastUserText,normalizeTurn,asksForAnalysis} from "./bulbul-conversation";

export type ManagementIntent="direct"|"diagnosis"|"priority"|"plan"|"growth"|"goals";
export const serviceDemand=(text:string)=>/اكتر خدم|اكثر خدم|اعلي خدم|ترتيب الخدمات|اداء الخدمات|حسب الخدم|most (?:booked|popular|profitable) service|service mix|top service/.test(normalizeTurn(text));
export function managementIntent(text:string):ManagementIntent{
 const q=normalizeTurn(text);
 if(serviceDemand(text))return "diagnosis";
 if(/المستهدف|تارجت|تار?جيت|هدف الشهر|اهداف الشهر|الهدف الشهري|تحقيق الهدف|ناقصنا كام.*هدف|monthly target|monthly goal|target gap|goal progress/.test(q))return "goals";
 if(/(?:مبيعات|حجوزات|عملاء) اكتر|(?:اكبر|نزود|نكبر) (?:ال)?(?:مبيعات|حجوزات)|(?:زود|ازود|نزيد|ازيد|نعلي|اعلي|زياد[ةه]|نرفع|ارفع|تحسين|حسن|نحسن|نطور|اطور|نضاعف|ننمي|نمو|boost|grow|increase|improve|more|growth).{0,45}(?:مبيعات|سيلز|حجوزات|ايراد|التحصيل|العملاء|sales|bookings|revenue|collections|clients)|(?:خط[ةه]|استراتيجي[ةه]|plan|strategy).{0,40}(?:مبيعات|سيلز|sales|growth|نمو)|ازاي نبيع اكتر|ازاي ابيع اكتر/.test(q))return "growth";
 if(/فرص (?:ضايعه|ضائعة|ضايعة|اعاده الحجز|اعادة الحجز)|فين الفرص|missed opportunities|رتب يومي|قسم(?:لي| لي)? (?:ال)?شغل|خط[ةه]|برنامج عمل|رتب.*(?:الشغل|اليوم|الاولويات)|خريطة طريق|اعمل ايه النهارده|اعمل ايه دلوقتي|نبدأ بايه|نشتغل علي ايه|action plan|daily plan|prioritize today|prioritise today|what should we do|roadmap/.test(q))return "plan";
 if(/اولوي|اهم (?:حاج[ةه]|مشكل[ةه]|قرار)|ابدا بايه|اول حاج[ةه]|priority|priorities|top issue|first step|daily briefing/.test(q))return /اولويات|priorities|briefing/.test(q)?"plan":"priority";
 if(asksForAnalysis(q)||/موقفنا ايه|وضعنا ايه|نقط الضعف|نقاط الضعف|فين الخلل|ايه اللي ناقص|ازاي نصلح|diagnos|bottleneck|weakness/.test(q))return "diagnosis";
 return "direct";
}
export const isSalesAnalysis=(text:string)=>managementIntent(text)==="diagnosis"&&/مبيعات|سيلز|sales/.test(normalizeTurn(text));
export const isCrossFunctionalGrowth=(text:string)=>managementIntent(text)==="goals"||managementIntent(text)==="growth"&&!/تحصيل|collections/.test(normalizeTurn(text));
export const wantsGoalData=(intent:ManagementIntent)=>intent==="growth"||intent==="goals"||intent==="plan";

type Decision={
 module:ManagerModule;id:string;rank:number;growth:boolean;title:string;evidence:string;action:string;check:string;href:string;
};
export type ManagementSnapshot={report:ManagerReport;data:ManagerState;goals:GoalView[]|null};
function scopedData(s:ManagementSnapshot):ManagerState{
 // Only successful, permitted aggregate reads can influence a decision.
 return Object.fromEntries(Object.entries(s.data).filter(([m,v])=>v&&Object.values(v).every(x=>typeof x==="number"&&Number.isFinite(x)&&x>=0)&&s.report.sections.some(x=>x.module===m)&&!s.report.unavailable.includes(m as ManagerModule))) as ManagerState;
}
export function managerDecisions(snapshot:ManagementSnapshot,locale:ChatInput["locale"]):Decision[]{
 const d=scopedData(snapshot),t=(a:string,b:string)=>locale==="ar"?a:b,n=(v:number)=>new Intl.NumberFormat(locale==="ar"?"ar-EG":"en-EG",{maximumFractionDigits:1}).format(v),money=(v:number)=>n(v)+t(" جنيه"," EGP");
 const decisions:Decision[]=[];
 const add=(module:ManagerModule,id:string,rank:number,growth:boolean,title:string,evidence:string,action:string,check:string,href?:string)=>{
  const section=snapshot.report.sections.find(s=>s.module===module);
  if(section)decisions.push({module,id,rank,growth,title,evidence,action,check,href:href??section.href});
 };
 if(d.health){const h=d.health;
  if(h.waUncertain||h.waFailed||h.waReview)add("health","wa-reconcile",0,false,t("حماية تأكيدات الحجز","Protect booking confirmations"),t(n(h.waUncertain)+" نتيجة واتساب غير محسومة، "+n(h.waFailed)+" فشل/رفض و"+n(h.waReview)+" طلب مراجعة.",n(h.waUncertain)+" uncertain WhatsApp results, "+n(h.waFailed)+" failed/rejected and "+n(h.waReview)+" jobs for review."),t("خلّي مسؤول التشغيل يطابق النتائج مع السجل؛ ممنوع إعادة إرسال النتيجة غير المحسومة.","Have operations reconcile outcomes with the ledger; do not resend uncertain results."),t("المقياس: النتائج غير المحسومة بعد المطابقة.","Measure unresolved results after reconciliation."),"/admin/whatsapp");
  if(h.hits>0)add("health","incident-triage",1,false,t("اعزل العطل المؤثر","Triage recorded incidents"),t(n(h.hits)+" حدث مرصود في "+n(h.operations)+" عملية؛ العدد مش تشخيص للسبب.",n(h.hits)+" recorded hits across "+n(h.operations)+" operations; counts do not diagnose the cause."),t("مسؤول التشغيل يراجع أحدث الأخطاء وتأثيرها على مسار الحجز قبل أي تغيير.","Operations should inspect recent errors and booking impact before changes."),t("المقياس: نتيجة إعادة اختبار المسار المتأثر.","Measure the affected flow's retest result."));
 }
 if(d.editing){const e=d.editing;
  if(e.editLate>0)add("editing","delivery-protect",2,false,t("حماية التسليم ورضا العميل","Protect deliveries and customer trust"),t(n(e.editLate)+" تسليم متأخر و"+n(e.editToday)+" مستحق اليوم.",n(e.editLate)+" overdue deliveries and "+n(e.editToday)+" due today."),t("مسؤول المونتاج يرتب المتأخر حسب موعد التسليم، يحدد مسؤول وموعد واقعي لكل مهمة، ويراجع المستحق اليوم.","Editing lead should order late jobs by due date, assign an owner and realistic completion time, and review today's queue."),t("المقياس: المتأخرات بعد نهاية اليوم.","Measure overdue deliveries at day end."));
  else if(e.editToday>0)add("editing","delivery-today",8,false,t("التسليم في الموعد","Keep today's deliveries on time"),t(n(e.editToday)+" تسليم مستحق اليوم.",n(e.editToday)+" deliveries due today."),t("راجع خطة التسليم وأولوية المشروعات مع فريق المونتاج.","Review delivery sequence with the editing team."),t("المقياس: التسليمات المستحقة التي اكتملت فعليًا.","Measure due deliveries actually completed."));
  if(e.leadLate+e.leadToday>0)add("editing","crm-convert",6,true,t("استرد فرص البيع من المتابعة","Recover sales opportunities from follow-up"),t(n(e.leadLate)+" متابعة متأخرة و"+n(e.leadToday)+" مستحقة اليوم"+(e.leadUnassigned?"، "+n(e.leadUnassigned)+" دون مسؤول مسجل":"")+".",n(e.leadLate)+" overdue and "+n(e.leadToday)+" due follow-ups"+(e.leadUnassigned?", "+n(e.leadUnassigned)+" without a recorded owner":"")+"."),t("مسؤول السيلز يراجع المتأخرة أولًا ويحدد الخطوة التالية ويحدث حالة كل عميل بعد التواصل المسموح.","Sales should review overdue leads first, select the next step, and update status after permitted contact."),t("المقياس: المتابعات المتأخرة المتبقية والحجوزات المؤكدة الناتجة.","Measure remaining overdue follow-ups and recorded confirmed bookings."),"/admin?section=crm&task=follow");
  if(e.rebookCandidates>0)add("editing","repeat-sales",10,true,t("إعادة الحجز قبل زيادة الإنفاق","Review repeat-booking opportunities"),t(n(e.rebookCandidates)+" عميل لديه جلسة مؤكدة حديثة ومفيش حجز مؤكد قادم؛ ده مش إذن للتواصل.",n(e.rebookCandidates)+" recent confirmed-session clients without an upcoming confirmed booking; not contact consent."),t("مسؤول السيلز يراجع العملاء المناسبين والتفضيلات وموافقة التواصل، ويقترح جلسة مرتبطة باحتياج حقيقي.","Sales should review relevant clients, preferences and consent, and propose a session based on an actual need."),t("المقياس: إعادة الحجوزات المؤكدة، مش عدد الرسائل.","Measure confirmed repeat bookings, not message count."),"/admin?section=crm");
  if(e.editUnassigned||e.leadUnassigned)add("editing","assign-work",9,false,t("أغلق فجوة المسؤولية","Close ownership gaps"),t(n(e.editUnassigned)+" مهمة مونتاج مفتوحة و"+n(e.leadUnassigned)+" متابعة مستحقة بلا مسؤول مسجل.",n(e.editUnassigned)+" open editing jobs and "+n(e.leadUnassigned)+" due follow-ups lack recorded owners."),t("راجع توزيع المهام مع الإدارة من لوحة بلبل؛ لكل مهمة مسؤول وموعد متابعة.","Review assignments with management in Bulbul; give each task an owner and review date."),t("المقياس: المهام المستحقة بلا مسؤول مسجل.","Measure due tasks without recorded owners."),"/admin/bulbul");
 }
 if(d.finance){const f=d.finance,net=f.bookingReceived+f.walletReceived-f.bookingRefunded-f.walletRefunded;
  if(f.pastDueCount>0)add("finance","collect",3,true,t("أولوية التحصيل من الجلسات السابقة","Prioritize past-session collections"),t(money(f.pastDueAmount)+" متبقي مسجل على "+n(f.pastDueCount)+" جلسة سابقة.",money(f.pastDueAmount)+" recorded balance across "+n(f.pastDueCount)+" past sessions."),t("مسؤول الحسابات يطابق الإيصالات والمدفوعات ثم يحدد المستحق الحقيقي قبل أي متابعة للعميل.","Accounts should reconcile receipts and establish genuine outstanding balances before client follow-up."),t("المقياس: المتبقي بعد مطابقة السجل، وليس وعدًا بالتحصيل.","Measure remaining balance after reconciliation, not promised collections."),"/admin?section=finance&task=unpaid");
  if(net<0)add("finance","cash-negative",4,false,t("راجع حركة النقد","Review negative recorded cash movement"),t("صافي حركة التحصيل هذا الشهر "+money(net)+"؛ ده مش صافي الربح.", "Recorded net cash this month is "+money(net)+"; not net profit."),t("راجع المرتجعات وحركات الدفع مع الحسابات قبل تغيير الأسعار أو الإنفاق.","Review refunds and payment movements with accounts before altering prices or spend."),t("المقياس: مطابقة التحصيل والمرتجعات مع السجل.","Measure reconciled receipts and refunds."));
 }
 if(d.bookings){const b=d.bookings;
  if(b.pendingReview>0)add("bookings","confirm-review",4,true,t("قرّب الطلبات من التأكيد","Move pending requests toward confirmation"),t(n(b.pendingReview)+" طلب حجز قادم في انتظار المراجعة.",n(b.pendingReview)+" upcoming booking requests awaiting review."),t("مسؤول الحجز يراجع الدفع والتوافر ويؤكد المطابق فقط؛ من غير قفل وقت لمجرد وجود طلب.","Bookings should verify payments and availability and confirm only eligible requests; pending requests do not hold slots."),t("المقياس: طلبات المراجعة المتبقية والحجوزات المؤكدة.","Measure remaining reviews and confirmed bookings."),"/admin?section=bookings&task=review");
  if(b.pendingDeposit>0)add("bookings","deposit-follow",5,true,t("تابع العربون المعلق","Follow up pending deposits"),t(n(b.pendingDeposit)+" طلب قادم لسه منتظر العربون.",n(b.pendingDeposit)+" upcoming requests waiting for deposit."),t("مسؤول الحجز يراجع حالة الدفع ويسأل عن عائق التأكيد دون ضغط أو وعد بتثبيت الوقت.","Bookings should verify payment status and identify the barrier without pressure or promising the slot."),t("المقياس: حالات دفع تم التحقق منها وحجوزات مؤكدة.","Measure verified payments and confirmed bookings."),"/admin?section=bookings&task=deposit");
  if(b.previousWeek>=5&&b.recentWeek<b.previousWeek*.75)add("bookings","demand-drop",11,true,t("حقق في انخفاض الحجوزات","Investigate the booking decline"),t(n(b.recentWeek)+" جلسة مؤكدة في آخر 7 أيام مكتملة مقابل "+n(b.previousWeek)+"؛ انخفاض "+n(100*(b.previousWeek-b.recentWeek)/b.previousWeek)+"%. مش سبب مثبت.",n(b.recentWeek)+" confirmed sessions in the last 7 complete days vs "+n(b.previousWeek)+"; down "+n(100*(b.previousWeek-b.recentWeek)/b.previousWeek)+"%. Cause not established."),t("قارن الطلبات الواردة والتحويل والساعات المتاحة في الفترتين قبل زيادة الإعلان أو خفض السعر.","Compare inquiries, conversion and available hours across both windows before increasing ads or cutting prices."),t("المقياس: الجلسات المؤكدة في أسبوع مكتمل مماثل.","Measure confirmed sessions in the next comparable complete week."),"/admin?section=agenda");
 }
 if(d.quotations){const q=d.quotations;
  if(q.expiring>0)add("quotations","quote-close",5,true,t("أغلق العروض قرب الانتهاء","Close near-expiry quotations"),t(n(q.expiring)+" عرض ساري بينتهي خلال 72 ساعة من "+n(q.validOpen)+" عرض مفتوح ساري.",n(q.expiring)+" valid quotes expire within 72 hours out of "+n(q.validOpen)+" valid open quotes."),t("مسؤول السيلز يراجع صاحب القرار والعائق الحقيقي ويقدم الخطوة المناسبة؛ لا خصم أو تمديد من غير اعتماد.","Sales should identify the decision maker and blocker, then offer an appropriate next step; no unapproved discount or extension."),t("المقياس: العروض المقبولة؛ القبول مش تحصيل أو تأكيد حجز.","Measure accepted quotes; acceptance is not payment or confirmed booking."));
 }
 if(d.marketing){const v=d.marketing;
  if(v.visits>=20&&v.priorVisits>=20&&v.converted<=v.visits&&v.priorConverted<=v.priorVisits&&v.priorConverted/v.priorVisits-v.converted/v.visits>=.05)add("marketing","funnel-check",12,true,t("راجع التحويل قبل شراء زيارات أكتر","Review conversion before buying more visits"),t("نسبة الزيارات المرتبطة بحجز مؤكد "+n(100*v.converted/v.visits)+"% مقابل "+n(100*v.priorConverted/v.priorVisits)+"% في الفترة السابقة (زيارات بموافقة التتبع).",n(100*v.converted/v.visits)+"% of consenting visits linked to confirmed bookings vs "+n(100*v.priorConverted/v.priorVisits)+"% previously."),t("مسؤول التسويق يراجع مصادر الزيارات وتجربة فتح الحجز وسلوك التحويل؛ الارتباط مش دليل على السبب.","Marketing should review traffic sources, booking-flow openings and conversion; correlation is not causation."),t("المقياس: نسبة الزيارات المرتبطة بحجز مؤكد في فترة قابلة للمقارنة.","Measure linked confirmed-booking rate in a comparable window."));
 }
 const gaps=d.bookings?.daysWithoutConfirmed;
 if(gaps!=null&&gaps>=3&&gaps<=7){
  const leads=d.editing?.rebookCandidates??0,offers=d.quotations?.expiring??0;
  const pressure=d.editing?.editLate??0;
  add("bookings","schedule-pipeline",offers||leads?4.5:9,true,t("استغلال فجوات الجدول","Review schedule opportunities"),
   t(n(gaps)+" أيام بلا جلسات مؤكدة خلال أسبوع من اليوم.",n(gaps)+" days without confirmed sessions in the next week.")+
   (offers?t(" عروض قرب الانتهاء: "," Expiring quotes: ")+n(offers)+".":"")+
   (leads?t(" مرشحين لإعادة الحجز: "," Rebooking candidates: ")+n(leads)+".":""),
   t("تحقق من التوافر والإغلاقات. ","Verify availability and closures. ")+(pressure?t("راجع قدرة المونتاج قبل وعد التسليم. ","Check editing capacity before promising delivery. "):"")+
   (offers?t("راجع العروض الأقرب للانتهاء أولًا.","Review quotes nearest expiry first."):leads?t("راجع العملاء المناسبين لإعادة الحجز.","Review suitable repeat clients."):t("حدد السيتات القابلة للحجز.","Identify bookable sets.")),
   t("المقياس: ساعات مؤكدة جديدة لنفس الفترة.","Measure new confirmed hours in that window."));
 }
 if(d.finance?.pastDueCount&&d.bookings?.pendingDeposit){
  const collect=decisions.find(x=>x.id==="collect");
  if(collect)collect.check+=t(" افصل المتأخر عن "+n(d.bookings.pendingDeposit)+" طلب مستني عربون؛ ما تحسبش العربون كتحصيل قبل تسجيله."," Separate overdue balances from "+n(d.bookings.pendingDeposit)+" pending deposits. Count only recorded receipts.");
 }
 return decisions.sort((a,b)=>a.rank-b.rank||a.id.localeCompare(b.id));
}

function diagnosis(module:ManagerModule,data:ManagerState,l:ChatInput["locale"]):string|null{
 const t=(a:string,b:string)=>l==="ar"?a:b,n=(v:number)=>new Intl.NumberFormat(l==="ar"?"ar-EG":"en-EG",{maximumFractionDigits:1}).format(v),money=(v:number)=>n(v)+t(" جنيه"," EGP");
 if(module==="bookings"&&data.bookings){const b=data.bookings;
  const change=b.previousWeek>=5?t(" ("+(b.recentWeek>=b.previousWeek?"+":"")+n(100*(b.recentWeek-b.previousWeek)/b.previousWeek)+"%)."," ("+(b.recentWeek>=b.previousWeek?"+":"")+n(100*(b.recentWeek-b.previousWeek)/b.previousWeek)+"%)."):t("؛ الأساس صغير للحكم على اتجاه ثابت.","; baseline too small for a reliable trend.");
  return t("الحجوزات: "+n(b.recentWeek)+" جلسة مؤكدة في آخر 7 أيام مكتملة مقابل "+n(b.previousWeek)+change+" القادم: "+n(b.nextSevenCount)+" جلسة مؤكدة، "+n(b.nextSevenHours)+" ساعة؛ مش نسبة إشغال.","Bookings: "+n(b.recentWeek)+" confirmed sessions vs "+n(b.previousWeek)+" in comparable seven-day windows"+change+" Upcoming: "+n(b.nextSevenCount)+" confirmed sessions, "+n(b.nextSevenHours)+" hours; not occupancy.")+(b.yesterdayCount!=null&&b.priorWeekdayCount!=null?t(" أمس مقابل نفس اليوم الأسبوع الماضي: "," Yesterday vs same weekday last week: ")+n(b.yesterdayCount)+" / "+n(b.priorWeekdayCount)+".":"")+
   (b.comparisonDays&&b.elapsedMonth!=null&&b.priorElapsedMonth!=null?t(" أول "+n(b.comparisonDays)+" يوم مكتمل من الشهر مقابل السابق: "," First "+n(b.comparisonDays)+" complete days vs prior month: ")+n(b.elapsedMonth)+" / "+n(b.priorElapsedMonth)+".":b.comparisonDays===0?t(" المقارنة الشهرية تبدأ بعد اكتمال أول يوم."," Monthly comparison starts after the first complete day."):"");
 }
 if(module==="finance"&&data.finance){const f=data.finance,net=f.bookingReceived+f.walletReceived-f.bookingRefunded-f.walletRefunded;
  return t("التحصيل: "+money(net)+" صافي حركة التحصيل هذا الشهر؛ قيمة الجلسات "+money(f.monthValue)+" تشمل المستقبل. المتبقي السابق "+money(f.pastDueAmount)+". الربح الفعلي يحتاج التكاليف.","Collections: "+money(net)+" recorded net cash this month; session value "+money(f.monthValue)+" includes future sessions. Past balances "+money(f.pastDueAmount)+". Actual profit requires costs.");
 }
 if(module==="quotations"&&data.quotations){const q=data.quotations;return t("العروض: "+n(q.validOpen)+" مفتوحة سارية، "+n(q.expiring)+" قرب الانتهاء، "+n(q.acceptedThisMonth)+" مقبولة هذا الشهر. القبول مش تحصيل.","Quotes: "+n(q.validOpen)+" valid open, "+n(q.expiring)+" near expiry, "+n(q.acceptedThisMonth)+" accepted this month. Acceptance is not payment.")}
 if(module==="editing"&&data.editing){const e=data.editing;return t("CRM والمونتاج: "+n(e.leadLate)+" متابعة متأخرة، "+n(e.editLate)+" تسليم متأخر، "+n(e.rebookCandidates)+" فرصة مراجعة لإعادة الحجز. الأعداد لا تقيس أداء موظف بعينه.","CRM & editing: "+n(e.leadLate)+" overdue follow-ups, "+n(e.editLate)+" overdue deliveries, "+n(e.rebookCandidates)+" repeat-booking review candidates. Counts do not rate individual staff.")}
 if(module==="marketing"&&data.marketing){const v=data.marketing,valid=v.visits>0&&v.opened<=v.visits&&v.converted<=v.visits;
  if(!valid)return t("التسويق: لا توجد عينة صالحة كافية لحساب النسب الحالية؛ راجع التتبع.","Marketing: no valid sample for current rates; review tracking.");
  return t("التسويق: "+n(100*v.opened/v.visits)+"% من الزيارات الموافقة على التتبع فتحت الحجز، "+n(100*v.converted/v.visits)+"% ارتبطت بحجز مؤكد. دي نسب من إجمالي الزيارات وليست مراحل متتابعة مثبتة."+((v.visits<20||v.priorVisits<20)?" عينة المقارنة محدودة.":""),"Marketing: "+n(100*v.opened/v.visits)+"% of consenting visits opened booking; "+n(100*v.converted/v.visits)+"% linked to confirmed bookings. Both use total visits, not a proven sequential funnel."+((v.visits<20||v.priorVisits<20)?" Comparative sample is limited.":""));
 }
 if(module==="health"&&data.health){const h=data.health;return t("التشغيل: "+n(h.hits)+" حدث مرصود و"+n(h.waUncertain)+" نتيجة واتساب غير محسومة. السجل وحده مش كفاية لتشخيص العطل.","Operations: "+n(h.hits)+" recorded hits and "+n(h.waUncertain)+" uncertain WhatsApp results. Logs alone do not establish the cause.")}
 return null;
}
const moduleNames:Record<ManagerModule,[string,string]>={health:["التشغيل","system health"],bookings:["الحجوزات","bookings"],finance:["التحصيل","collections"],quotations:["العروض","quotations"],editing:["CRM والمونتاج","CRM & editing"],marketing:["التسويق","marketing"]};
export function managementReply(input:ChatInput,s:ManagementSnapshot):ConversationReply|null{
 const mode=managementIntent(lastUserText(input)),l=input.locale,t=(ar:string,en:string)=>l==="ar"?ar:en,n=(v:number)=>new Intl.NumberFormat(l==="ar"?"ar-EG":"en-EG",{maximumFractionDigits:2}).format(v);
 if(mode==="direct")return null;
 const data=scopedData(s),modules=s.report.sections.filter(x=>data[x.module]).map(x=>x.module);
 const missing=s.report.unavailable.length?"\n"+t("بيانات مش متاحة: ","Unavailable: ")+s.report.unavailable.map(m=>moduleNames[m][l==="ar"?0:1]).join("، ")+".":"";
 const result=(reply:string,actions:ConversationReply["actions"]=[]):ConversationReply=>({reply:reply+missing,actions,verified:[],deterministic:true});
 if(!modules.length)return result(t("مش هقدر أبني قرار موثوق من غير بيانات متاحة. راجع الأقسام المطلوبة الأول.","No reliable decision is possible without available data. Check the requested sections."));
 if(serviceDemand(lastUserText(input))){
  const mix=data.bookings&&serviceMix(data.bookings,l);
  return result((mix?t("الجلسات المؤكدة في آخر ٣٠ يوم مكتمل: ","Confirmed sessions in the last 30 complete days: ")+mix+". ":t("توزيع الجلسات مش متاح. ","Service breakdown unavailable. "))+t("تحديد الربحية محتاج تكلفة وإيراد كل خدمة.","Profitability requires costs and revenue per service."));
 }
 const decisions=managerDecisions(s,l);
 const actionFor=(d:Decision)=>({label:d.title,href:d.href});
 const block=(d:Decision,full:boolean)=>d.title+": "+d.evidence+"\n"+d.action+(full?" "+d.check:"");
 if(decisions.length&&/^(?:طب |طيب )?(?:ليه اخترت|ليه دي|ليه ده|ليه الاول|اشمعن[اه]|why this|why first|why that)/.test(normalizeTurn(lastUserText(input)))){
  const top=decisions[0];
  return result(t("الأولوية حسب آخر بيانات متاحة — ","Priority based on current data — ")+block(top,true),[actionFor(top)]);
 }
 const scopedGoals=(s.goals??[]).filter(g=>modules.includes(goalModule(g.key) as ManagerModule));
 const goalLines=scopedGoals.filter(g=>g.target!==null&&g.actual!==null).filter(g=>mode!=="growth"||g.direction==="min").sort((a,b)=>Number(b.state==="pending")-Number(a.state==="pending")).slice(0,mode==="goals"?5:3).map(g=>g.label+": "+n(g.actual!)+" / "+n(g.target!)+(g.unit==="EGP"?t(" جنيه"," EGP"):"")+" — "+(g.state==="met"?t("محقق","met"):t("الفجوة ","gap ")+(g.gap===null?t("غير متاحة","unavailable"):n(g.gap)))+(g.direction==="min"&&g.target!>0?" ("+n(Math.floor(g.actual!*1000/g.target!)/10)+"%)":g.direction==="max"&&g.state==="pending"?t(" فوق الحد"," above limit"):""));
 const goalAction={label:t("مراجعة أهداف بلبل","Review Bulbul goals"),href:"/admin/bulbul"};
 if(mode==="goals"){
  if(s.goals===null)return result(t("الأهداف المسجلة مش متاحة دلوقتي. مش هخمن التارجت؛ راجع لوحة بلبل.","Saved goals are unavailable. I won't guess the target; review Bulbul."),[goalAction]);
  if(!goalLines.length)return result(t("مفيش أهداف محددة ببيانات متاحة للفترة الحالية. حدد التارجت من لوحة بلبل الأول عشان أحسب الفجوة وأتابعها.","No configured targets with available data for the current period. Set targets in Bulbul before calculating gaps."),[goalAction]);
  const gapModules=new Set<ManagerModule|undefined>(scopedGoals.filter(g=>g.state==="pending").map(g=>goalModule(g.key)));
  const next=decisions.filter(d=>gapModules.has(d.module)).slice(0,2);
  return result(t("موقف التارجت الحالي:\n","Current target progress:\n")+goalLines.join("\n")+(next.length?"\n"+t("لتحسين النتيجة: ","To improve results: ")+next.map(d=>d.action).join(" "):"")+t("\nالأرقام المسجلة مش توقع للنتيجة النهائية.","\nRecorded figures are not a forecast."),[goalAction,...next.map(actionFor)]);
 }
 if(mode==="growth"){
  const collectionGoal=/تحصيل|collections/.test(normalizeTurn(lastUserText(input)));
  const ranked=decisions.filter(d=>d.growth&&(collectionGoal?d.module==="finance":d.id!=="collect"));
  const chosen=ranked.slice(0,3);
  const leading=collectionGoal?t("رأيي: طابق الأرصدة والمدفوعات أولًا ثم تابع المستحق الحقيقي؛ التحصيل مش مبيعات جديدة.","My recommendation: reconcile balances and payments before following up genuine amounts due; collections are not new sales."):t("رأيي: اقفل فرص البيع الموجودة الأول قبل إنفاق أو خصم جديد.","My recommendation: convert existing opportunities before new spend or discounts.");
  const risk=decisions.find(d=>!d.growth&&d.rank<=2);
  const evidence=chosen.length?"\n"+chosen.map(d=>block(d,false)).join("\n"):t("\nمفيش فرصة بيع عاجلة مثبتة في المؤشرات المتاحة. راجع مسار العميل من الاستفسار للعرض والحجز.","\nAvailable indicators show no verified urgent sales opportunity. Review the journey from inquiry to quote to booking.");
  return result(leading+(risk?"\n"+t("انتبه لجودة التشغيل: ","Protect service quality: ")+risk.title+".":"")+evidence+(goalLines.length?"\n"+t("التارجت: ","Target: ")+goalLines.join("؛ "):"")+(collectionGoal?t("\nالمقياس: صافي التحصيل المسجل والمتبقي بعد المطابقة، مش الربح.","\nMeasure recorded net cash and reconciled balances, not profit."):t("\nالمقياس الأساسي: حجوزات مؤكدة وعروض مقبولة؛ مش عدد الرسائل وحده.","\nPrimary measures: confirmed bookings and accepted quotes, not message volume alone.")),chosen.map(actionFor));
 }
 if(mode==="diagnosis"){
  const selling=isSalesAnalysis(lastUserText(input)),includeCash=/تحصيل|مالي|ايراد|collections|finance|cash|revenue/.test(normalizeTurn(lastUserText(input)));
  const relevant=selling?modules.filter(m=>m!=="health"&&(m!=="finance"||includeCash)):modules;
  const facts=relevant.slice(0,4).map(m=>diagnosis(m,data,l)).filter((x):x is string=>!!x);
  const cause=/ليه|سبب|why|cause/.test(normalizeTurn(lastUserText(input)));
  const relevantDecisions=selling?decisions.filter(d=>d.growth&&(includeCash||d.id!=="collect")):decisions;
  const top=(cause?relevantDecisions.find(d=>d.id==="demand-drop"||d.id==="funnel-check"):undefined)??relevantDecisions[0];
  return result((facts.length?facts.join("\n"):t("المؤشرات المطلوبة مش متاحة في الأقسام المسموح بيها.","Requested indicators are not available in the permitted modules."))+(top?"\n"+t("قراري المقترح: ","Recommended decision: ")+top.action+" "+top.check:"\n"+t("مفيش مؤشر عاجل مثبت في الأقسام المقروءة. راجع الاتجاه في فترة مماثلة.","No verified urgent signal in the modules read. Review comparable periods."))+t("\nالأرقام لا تثبت السبب؛ نحتاج بيانات مسار الطلب والتشغيل المناسبة.","\nFigures do not establish causation; inspect the relevant request and operations records."),top?[actionFor(top)]:[]);
 }
 const opportunities=/فرص|opportunities/.test(normalizeTurn(lastUserText(input)));
 const chosen=(opportunities?decisions.filter(x=>x.growth&&x.id!=="collect"):decisions).slice(0,mode==="priority"?1:3);
 if(!chosen.length)return result(t("مفيش حالة عاجلة مثبتة في البيانات المتاحة. حافظ على المتابعة اليومية للحجوزات والتسليمات، وراجع أهداف الشهر.","No verified urgent condition in available data. Maintain daily booking and delivery checks and review monthly goals."),[goalAction]);
 return result(t(mode==="priority"?"أهم قرار دلوقتي:":"خطة العمل بالترتيب:",mode==="priority"?"Top decision now:":"Prioritized action plan:")+"\n"+chosen.map(d=>block(d,true)).join("\n")+(mode==="plan"?t("\nدي توصيات للتنفيذ بموافقة الإدارة، مش مهام اتنفذت.","\nThese are recommendations for management approval, not completed tasks."):""),chosen.map(actionFor));
}
