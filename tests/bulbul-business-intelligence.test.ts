import assert from "node:assert/strict";
import {test} from "node:test";
import {parseChat,chatScope,chatTopics,chatAllowed,type ChatInput} from "../src/lib/chat-policy";
import {managementIntent,managementReply,managerDecisions,type ManagementSnapshot} from "../src/lib/bulbul-management";
import {makeManagerReport,managerModules,type ManagerData, type ManagerModule, type ManagerState} from "../src/lib/studio-manager-policy";
import {buildGoalViews} from "../src/lib/bulbul-core-policy";
import {chatRecommendationInput,chatSalesRequirements} from "../src/lib/bulbul-intent";
import {customerConversation,recommendationReply} from "../src/lib/bulbul-personality";
import type {Answer} from "../src/lib/ai-assistant-data";
import type {SalesRecommendation} from "../src/lib/sales-assistant-policy";
import {customerTopics,managerTopics} from "../src/lib/ai-assistant-policy";
const q=(...texts:string[]):ChatInput=>parseChat({locale:"ar",messages:texts.map((content,i)=>({role:i%2?"assistant":"user",content}))})!;
const sample:ManagerData={
 bookings:{todayCount:2,nextSevenCount:4,nextSevenHours:7,previousWeek:10,recentWeek:5,pendingReview:3,pendingDeposit:2,stalePending:1},
 finance:{monthSessions:8,monthValue:9000,pastDueCount:2,pastDueAmount:1400,bookingReceived:5000,bookingRefunded:300,walletReceived:1000,walletRefunded:100},
 quotations:{validOpen:5,expiring:2,expiredOpen:3,acceptedThisMonth:2},
 editing:{leadToday:1,leadLate:2,leadUnassigned:1,editToday:2,editLate:1,editUnassigned:1,rebookCandidates:3},
 marketing:{visits:50,opened:20,converted:5,priorVisits:40,priorConverted:8,assistantVisits:12,assistantResults:5,assistantBookingClicks:4,assistantQuoteClicks:2,assistantConfirmedVisits:1},
 health:{hits:4,operations:2,waAutomatic:1,waDelivered:7,waFailed:1,waUncertain:1,waReview:2,waEstimatedMicros:1650000,waLimitMicros:2000000}
};
const now=new Date("2026-12-30T10:00:00Z");
const snapshot=(data:ManagerState=sample,scopes:readonly ManagerModule[]=managerModules):ManagementSnapshot=>({report:makeManagerReport("overview","ar",scopes,data,now,"2026-12-30"),data,goals:buildGoalViews(scopes,data,[{key:"monthly_sessions",target:12,version:0},{key:"monthly_cash",target:8000,version:0},{key:"overdue_edits",target:0,version:0}],"ar")});
const ctl={managerEnabled:true,customerEnabled:true,managerTopics,customerTopics,version:0,modelMonthlyLimit:300};
const catalog:Answer={summary:"Current catalogue",facts:[
 {label:"ريلز · ساعة",value:"١٬٨٦٠ جنيه"},{label:"ريلز · يشمل حسب الكتالوج",value:"التصوير"},
 {label:"باقة · 5 ريلز · الحجز والدفع مع الفريق",value:"٣٬٠٠٠ جنيه"},
 {label:"باقة · 10 ريلز · الحجز والدفع مع الفريق",value:"٥٬٠٠٠ جنيه"}
],actions:[{label:"الأسعار",href:"/ar/pricing"},{label:"الحجز",href:"/ar/sets",kind:"book"}]};
test("executive plan ranks actual operational blockers before growth; provides accountable action and success measure",()=>{
 const input=q("رتب أولويات النهارده");
 assert.equal(chatScope("owner",input),"business");
 assert.deepEqual(chatTopics("owner",input),["overview"]);
 const r=managementReply(input,snapshot())!;
 assert.match(r.reply,/خطة العمل بالترتيب/);assert.match(r.reply,/غير محسومة/);assert.match(r.reply,/تسليم متأخر/);
 assert.match(r.reply,/المقياس/);assert.match(r.reply,/مش مهام اتنفذت/);assert.equal(r.actions.length,3);assert.equal(r.deterministic,true);
 assert.ok(r.reply.indexOf("حماية تأكيدات")<r.reply.indexOf("حماية التسليم"));
 assert.ok(r.reply.length<1600);
});
test("growth plan prioritizes existing demand, not blindly advertising, discounting or counting collections as new sales",()=>{
 const input=q("ازاي نزود المبيعات؟");assert.equal(managementIntent(input.messages[0].content),"growth");assert.deepEqual(chatTopics("owner",input),["overview"]);
 const r=managementReply(input,snapshot())!;
 assert.match(r.reply,/قبل إنفاق أو خصم جديد/);assert.match(r.reply,/مراجعة/);assert.match(r.reply,/حجوزات مؤكدة/);assert.match(r.reply,/عرض ساري/);assert.doesNotMatch(r.reply,/أولوية التحصيل من الجلسات السابقة/);
 assert.equal(r.deterministic,true);assert.ok(r.reply.length<1600);
 const collect=q("ازاي ازود التحصيل؟");assert.deepEqual(chatTopics("owner",collect),["finance"]);
 const c=managementReply(collect,snapshot(sample,["finance"]))!;
 assert.match(c.reply,/التحصيل مش مبيعات جديدة/);assert.match(c.reply,/١٬٤٠٠ جنيه/);assert.doesNotMatch(c.reply,/عرض ساري/);
});
test("sales diagnosis reads the pipeline instead of treating cash as new sales",()=>{
 const input=q("حلل المبيعات");assert.deepEqual(chatTopics("owner",input),["overview"]);
 const r=managementReply(input,snapshot())!;
 assert.match(r.reply,/العروض/);assert.match(r.reply,/CRM والمونتاج/);assert.match(r.reply,/التسويق/);
 assert.doesNotMatch(r.reply,/تأكيدات واتساب|صافي حركة التحصيل/);
});
test("monthly goal response reads actual permitted goals, calculates gaps, and does not invent targets",()=>{
 const input=q("موقف التارجت الشهري إيه؟");assert.deepEqual(chatTopics("owner",input),["overview"]);
 const r=managementReply(input,snapshot())!;
 assert.match(r.reply,/٨ \/ ١٢/);assert.match(r.reply,/الفجوة ٤/);assert.match(r.reply,/٥٬٦٠٠ \/ ٨٬٠٠٠/);assert.match(r.reply,/الفجوة ٢٬٤٠٠/);
 assert.match(managementReply(input,{...snapshot(),goals:null})!.reply,/مش هخمن التارجت/);
 assert.match(managementReply(input,{...snapshot(),goals:[]})!.reply,/مفيش أهداف/);
});
test("booking diagnostic computes comparative change, avoids unsupported cause and occupancy",()=>{
 const input=q("ليه الحجوزات قلت؟");assert.deepEqual(chatTopics("owner",input),["bookings"]);
 const r=managementReply(input,snapshot(sample,["bookings"]))!;
 assert.match(r.reply,/٥.*مقابل ١٠/);assert.match(r.reply,/-٥٠/);assert.match(r.reply,/مش نسبة إشغال/);assert.match(r.reply,/لا تثبت السبب/);assert.match(r.reply,/الطلبات الواردة/);
});
test("small samples and zero baseline do not lead to made-up conversion, percentage decrease, or cause",()=>{
 const data={...sample,bookings:{...sample.bookings,previousWeek:0,recentWeek:0},marketing:{...sample.marketing,visits:0,opened:0,converted:0,priorVisits:0,priorConverted:0}};
 const r=managementReply(q("حلل الحجوزات والتسويق"),snapshot(data,["bookings","marketing"]))!;
 assert.match(r.reply,/الأساس صغير/);assert.match(r.reply,/لا توجد عينة صالحة/);assert.doesNotMatch(r.reply,/NaN|Infinity/);
 assert.ok(!managerDecisions(snapshot(data,["bookings","marketing"]),"ar").some(d=>d.id==="demand-drop"||d.id==="funnel-check"));
});
test("restricted/failed modules cannot influence decisions, numeric evidence, goals, or links",()=>{
 const s=snapshot(sample,["bookings"]);s.goals=snapshot().goals; // even accidentally supplied goal data cannot cross the report scope
 const r=managementReply(q("رتب أولويات النهارده"),s)!;
 assert.ok(r.actions.every(a=>a.href.includes("bookings")||a.href.includes("agenda")||a.href.includes("bulbul")));
 assert.doesNotMatch(r.reply,/واتساب|مونتاج|١٬٤٠٠/);
 assert.match(managementReply(q("موقف التارجت الشهري"),s)!.reply,/مفيش أهداف/);
 const failed=snapshot({...sample,health:undefined},["health"]);assert.match(managementReply(q("حلل الأعطال"),failed)!.reply,/مش هقدر/);
 assert.equal(chatAllowed({...ctl,managerTopics:["overview","bookings"]},"owner",q("حلل التحصيل")),false);
});
test("sales understands colloquial quantities and budgets, including thousands and duration",()=>{
 const scenarios:[string,number,number|null,string][]=[
  ["عايز خمسة ريلز وميزانيتي تلات الاف جنيه",5,3000,"reels_count"],
  ["عايز ١٠ ريلز ومعايا ٧٠٠٠ جنيه",10,7000,"reels_count"],
  ["عاوز خمستاشر ساعة باقة بودكاست وميزانيتي 10 الاف",15,10000,"hours_package"],
  ["عايز ساعتين لوكيشن ومعايا ١٥٠٠",2,1500,"session"],
  ["عايز عشرة ريلز في جلسة واحدة وميزانيتي 3.5 الف",10,3500,"reels_count"],
 ];
 for(const [text,quantity,budget,intent] of scenarios){const r=chatRecommendationInput(q(text));assert.equal(r?.quantity,quantity,text);assert.equal(r?.budget,budget,text);assert.equal(r?.intent,intent,text)}
});
test("sales retains verified user requirements across clarification and closing, not fabricated assistant history",()=>{
 let input=q("عايز اصور ريلز","كام ريل؟","خمسة","تمام","ميزانيتي ٣ آلاف جنيه");
 let r=chatRecommendationInput(input);assert.equal(r?.quantity,5);assert.equal(r?.budget,3000);
 input=q("عايز 5 ريلز وميزانيتي 3000 جنيه","عرض موجود","تمام احجز");
 assert.deepEqual(chatTopics("customer",input),["reels","booking"]);r=chatRecommendationInput(input);assert.equal(r?.quantity,5);assert.equal(r?.budget,3000);
 assert.equal(chatRecommendationInput(q("عايز اصور ريلز","5 ريلز بـ3000 جنيه","تمام احجز")),null);
 assert.equal(chatRecommendationInput(q("عايز 5 ريلز","رد","متاح بكرة؟")),null);
 assert.equal(chatRecommendationInput(q("عايز 5 ريلز","رد","انت مين","أنا بلبل","تمام احجز")),null);
});
test("sales does not silently downscope, assume multiple sessions, or spend unspecified budgets",()=>{
 assert.equal(chatRecommendationInput(q("عايز 5 ريلز على جلستين")),null);
 const r=customerConversation(q("عايز 5 ريلز على جلستين"),["reels"],[catalog]);assert.match(r.reply,/جلسة واحدة/);assert.equal(r.actions[0].kind,"quote");
 assert.equal(chatRecommendationInput(q("عايز 5 ريلز و 2 ساعات")),null);
 assert.equal(chatRecommendationInput(q("عايز 5 ريلز وميزانيتي لسه مش محددة"))?.budget,null);
 assert.equal(chatRecommendationInput(q("عايز 5 ريلز ومعايا مبلغ معين")),null);
 assert.equal(chatRecommendationInput(q("عايز 5 ريلز","رد","لا مش عايز احجز دلوقتي")),null);
 assert.equal(chatRecommendationInput(q("عايز 5 ريلز","رد","عايز بودكاست ساعتين"))?.service,"podcast");
});
test("comparison explains value per reel without upselling unnecessarily",()=>{
 const r=customerConversation(q("5 ريلز ولا 10 ريلز؟"),["reels"],[catalog]);
 assert.match(r.reply,/٦٠٠ جنيه\/ريل/);assert.match(r.reply,/٥٠٠ جنيه\/ريل/);assert.match(r.reply,/الأوفر لكل ريل: ١٠/);assert.match(r.reply,/محتوى مش محتاجه/);
 assert.doesNotMatch(r.reply,/١٬٨٦٠/);
});
test("portfolio proof and content sales strategy do not invent claims or pressure a booking",()=>{
 const input=q("ليه اختاركم؟");assert.equal(chatScope("customer",input),"business");
 const r=customerConversation(input,["catalog"],[catalog]);assert.equal(r.actions[0].href,"/ar/portfolio");assert.match(r.reply,/جودة الشغل/);
 const food=customerConversation(q("عندي مطعم وعايز ازود المبيعات من الريلز تنصحني بإيه؟"),["reels"],[catalog]);assert.match(food.reply,/التحضير للتقديم/);assert.match(food.reply,/الطلبات والاستفسارات/);assert.deepEqual(food.actions,[]);
 const compare=customerConversation(q("عايز أزود المبيعات ريلز ولا بودكاست؟"),["reels","podcast"],[catalog,catalog]);assert.match(compare.reply,/ابدأ بالريلز/);
});

test("manager shows all configured goals, flags excessive delays and prioritizes gaps",()=>{
 const s=snapshot();
 s.goals=buildGoalViews(managerModules,sample,["monthly_sessions","monthly_cash","accepted_quotes","overdue_edits","overdue_followups"].map((key,i)=>({key:key as import("../src/lib/bulbul-core-policy").GoalKey,target:[8,8000,2,0,0][i],version:0})),"ar");
 const answer=managementReply(q("موقف التارجت الشهري"),s)!.reply;
 assert.match(answer,/٧٠%/);assert.match(answer,/فوق الحد/);assert.ok(answer.indexOf("الفجوة")<answer.indexOf("محقق"));
 for(const goal of s.goals)assert.ok(answer.includes(goal.label));
});

test("why this priority uses current evidence and a measurable check",()=>{
 const s=snapshot(sample,["finance"]);
 const top=managerDecisions(s,"ar")[0];
 const input=q("راجع التحصيل","رقم غير موثوق 987654","ليه اخترت ده؟");
 assert.deepEqual(chatTopics("owner",input),["finance"]);
 const r=managementReply(input,s)!;
 assert.ok(r.reply.includes(top.evidence)&&r.reply.includes(top.check));
 assert.doesNotMatch(r.reply,/987654/);
});

test("calendar review ties scoped quotes and rebooking to gaps without exposing restricted signals",()=>{
 const data={...sample,bookings:{...sample.bookings,daysWithoutConfirmed:4,comparisonDays:10,elapsedMonth:4,priorElapsedMonth:12,yesterdayCount:2,priorWeekdayCount:3}};
 const full=snapshot(data);
 assert.ok(full.report.alerts.some(a=>a.id==="monthly-slowdown"));
 const plan=managerDecisions(full,"en").find(d=>d.id==="schedule-pipeline")!;
 assert.match(plan.evidence,/Expiring quotes: 2.*Rebooking candidates: 3/);
 assert.match(plan.action,/editing capacity/);
 const limited=snapshot(data,["bookings"]);
 const solo=managerDecisions(limited,"en").find(d=>d.id==="schedule-pipeline")!;
 assert.doesNotMatch(JSON.stringify(solo),/quotes|editing|clients/i);
 assert.match(managementReply(q("حلل الحجوزات"),limited)!.reply,/أمس.*٤ \/ ١٢/);
 assert.match(managerDecisions(full,"en").find(d=>d.id==="collect")!.check,/2 pending deposits/);
 assert.equal(chatScope("owner",q("فين الفرص الضايعة")),"business");
});
test("early month and missing calendar data do not trigger speculative alerts",()=>{
 const s=snapshot({...sample,bookings:{...sample.bookings,comparisonDays:0,elapsedMonth:0,priorElapsedMonth:50}});
 assert.ok(!s.report.alerts.some(a=>["monthly-slowdown","schedule-review"].includes(a.id)));
 assert.match(managementReply(q("حلل الحجوزات"),s)!.reply,/اكتمال أول يوم/);
});
test("service ranking counts confirmed sessions, with no implied profit or hidden module access",()=>{
 const data={...sample,bookings:{...sample.bookings,reels30:7,photo30:0,podcast30:2,location30:4,other30:0,editing30:0}};
 const i=q("إيه أكتر خدمة مربحة؟");
 assert.deepEqual(chatTopics("owner",i),["bookings"]);
 assert.match(managementReply(i,snapshot(data))!.reply,/ريلز ٧.*لوكيشن ٤.*بودكاست ٢.*تكلفة/);
 assert.doesNotMatch(managementReply(i,snapshot(data,["finance"]))!.reply,/ريلز/);
});
