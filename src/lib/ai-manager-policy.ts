// Deliberately no mutable tools, user-provided prompts or customer records.
export type ManagerActor={isOwner:boolean;canTeam:boolean;canBookings:boolean;canQuotations:boolean};
export function canUseAiManager(u:ManagerActor|null|undefined):boolean {
 return !!u&&(u.isOwner||(u.canTeam&&u.canBookings));
}
export function managerScope(u:ManagerActor) {
 return {operations:canUseAiManager(u),quotations:u.isOwner||u.canQuotations,owner:u.isOwner};
}
export const managerTopics=["brief","bookings","clients","quotes","system"] as const;
export type ManagerTopic=typeof managerTopics[number];
export function canAnalyzeTopic(u:ManagerActor|null|undefined,value:unknown):value is ManagerTopic {
 if(!u||!canUseAiManager(u)||typeof value!=="string"||!managerTopics.includes(value as ManagerTopic))return false;
 return value==="system"?u.isOwner:value==="quotes"?managerScope(u).quotations:true;
}
export const modelId="openai/gpt-4.1-mini";
export const dailyAnalysisLimit=10;
export function managerModelReady(env:Record<string,string|undefined>=process.env){
 return env.VERCEL_ENV==="production"&&env.AI_MANAGER_MODE==="live"&&!!env.VERCEL_OIDC_TOKEN;
}
export const topicInstructions:Record<ManagerTopic,string>={
 brief:"Summarize the most important operational findings and propose up to three priorities.",
 bookings:"Analyze booking demand, upcoming scheduled hours and booking follow-up priorities. Do not infer occupancy percentage or profit.",
 clients:"Suggest respectful CRM follow-up priorities. Do not identify clients or imply consent to send messages.",
 quotes:"Analyze active quotation pipeline and suggest follow-up priorities.",
 system:"Review recorded incidents, WhatsApp confirmation status, estimated spend and measurement gaps; do not infer current outage from historical incidents."
};
export type ManagerSnapshot={
 asOf:string;day:string;month:string;
 operations:{todayConfirmed:number;nextSevenConfirmed:number;nextSevenHours:number;monthConfirmed:number;monthHours:number;
 pendingReview:number;activeDeposits:number;dueFollowups:number;dueEdits:number;recentRequests:number;previousRequests:number;rebookCandidates:number};
 quotations?:{open:number;expiring:number;acceptedMonth:number};
 owner?:{finance:{monthCashBookingCents:number;recordedNetCents:number;outstandingCents:number};
  system:{incidentHits:number;criticalHits:number;errorHits:number;warningHits:number;confirmedAutomatic:boolean;failedConfirmations:number;uncertainConfirmations:number;reviewJobs:number;estimatedMicros:number;limitMicros:number};
  conversion:{visits:number;confirmedVisits:number}};
};
export type Insight={level:"urgent"|"review"|"info";title:[string,string];detail:[string,string];href:string};
export function managerInsights(s:ManagerSnapshot):Insight[]{
 const a:Insight[]=[],o=s.operations;
 const add=(level:Insight["level"],title:Insight["title"],detail:Insight["detail"],href:string)=>a.push({level,title,detail,href});
 if(s.owner?.system.criticalHits)add("urgent",["أعطال حرجة مسجلة","Recorded critical incidents"],[`تم رصد ${s.owner.system.criticalHits} واقعة خلال آخر 24 ساعة. راجع السبب؛ لا يعني ذلك استمرار العطل.`,`${s.owner.system.criticalHits} hits in the last 24 hours; investigate, not proof of an ongoing outage.`],"/admin?section=health");
 if(o.pendingReview)add("urgent",["حجوزات تنتظر المراجعة","Bookings awaiting review"],[`${o.pendingReview} طلب إثبات دفع يحتاج مراجعة.`,`${o.pendingReview} payment-proof requests need review.`],"/admin?section=bookings&task=review");
 if(o.dueEdits)add("urgent",["تسليمات حان موعدها","Editing due"],[`${o.dueEdits} مهمة مؤكدة موعدها اليوم أو قبله ولم تُسلَّم.`,`${o.dueEdits} confirmed editing tasks due today or earlier, not delivered.`],"/admin?section=jobs");
 if(s.owner&&(s.owner.system.failedConfirmations||s.owner.system.uncertainConfirmations||s.owner.system.reviewJobs))add("urgent",["تأكيدات واتساب تحتاج مراجعة","WhatsApp confirmation review"],[`${s.owner.system.failedConfirmations} فشل/رفض، ${s.owner.system.uncertainConfirmations} نتائج غير محسومة هذا الشهر و${s.owner.system.reviewJobs} طلب مراجعة. لا تعِد إرسال نتيجة غير محسومة.`,`${s.owner.system.failedConfirmations} failures/rejections, ${s.owner.system.uncertainConfirmations} uncertain this month and ${s.owner.system.reviewJobs} queued reviews. Never resend an uncertain result.`],"/admin/whatsapp");
 if(s.owner&&!s.owner.system.confirmedAutomatic)add("review",["التأكيد التلقائي متوقف","Automatic confirmation off"],["راجع حالة النظام؛ لا تغيّر الإعدادات من المدير الذكي.","Review the WhatsApp setting; AI Manager cannot change it."],"/admin/whatsapp");
 if(s.owner&&s.owner.system.limitMicros>0&&s.owner.system.estimatedMicros>=s.owner.system.limitMicros*.8)add("review",["ميزانية واتساب قريبة من السقف","WhatsApp budget near limit"],["وصل التقدير إلى 80% أو أكثر من السقف؛ راجع لوحة التكلفة.","Estimated usage reached at least 80% of the limit; review the ledger."],"/admin/whatsapp");
 if(o.activeDeposits)add("review",["عربون في انتظار العميل","Awaiting deposit"],[`${o.activeDeposits} طلب مستقبلي ما زال داخل مهلة العربون.`,`${o.activeDeposits} upcoming requests are inside the deposit window.`],"/admin?section=bookings&task=deposit");
 if(o.dueFollowups)add("review",["متابعات مستحقة","CRM follow-ups due"],[`${o.dueFollowups} متابعة مسجلة موعدها اليوم أو قبله.`,`${o.dueFollowups} recorded follow-ups due today or earlier.`],"/admin?section=crm&task=follow");
 if(s.quotations?.expiring)add("review",["عروض توشك على الانتهاء","Quotes expiring soon"],[`${s.quotations.expiring} عرض مفتوح ينتهي خلال 7 أيام.`,`${s.quotations.expiring} open quotes expire within seven days.`],"/admin/quotations");
 if(o.recentRequests<o.previousRequests&&o.previousRequests>0)add("review",["الطلبات أقل من الفترة السابقة","Requests below prior period"],[`${o.recentRequests} مقابل ${o.previousRequests} في فترتين متساويتين من 30 يومًا؛ لا يثبت ذلك سبب الانخفاض.`,`${o.recentRequests} vs ${o.previousRequests} across equal 30-day periods; the cause is not established.`],"/admin?section=bookings");
 if(o.rebookCandidates)add("info",["فرص إعادة الحجز","Possible repeat bookings"],[`${o.rebookCandidates} عميل حجز مؤكد خلال 90 يومًا الماضية بلا حجز مؤكد ابتداءً من اليوم. راجع الموافقة قبل التواصل.`,`${o.rebookCandidates} clients with a confirmed session in the last 90 days and no confirmed booking from today. Check consent before contact.`],"/admin?section=crm");
 return a.sort((x,y)=>["urgent","review","info"].indexOf(x.level)-["urgent","review","info"].indexOf(y.level));
}
// Explicit projection: only numeric aggregates and dates, no row contents or free-text.
export function projectModelFacts(s:ManagerSnapshot,topic:ManagerTopic){
 const facts={asOf:s.asOf,day:s.day,month:s.month,operations:s.operations,
  ...(s.quotations&&(topic==="brief"||topic==="quotes")?{quotations:s.quotations}:{}),
  ...(s.owner&&topic==="brief"?{owner:s.owner}:{}),
  ...(s.owner&&topic==="system"?{system:s.owner.system,conversion:s.owner.conversion}:{})};
 return JSON.stringify(facts);
}
