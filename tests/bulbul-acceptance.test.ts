import {test} from "node:test";
import assert from "node:assert/strict";
import {chatRecommendationInput,salesDialogue} from "../src/lib/bulbul-intent";
import {socialReply,groundedShortReply} from "../src/lib/bulbul-personality";
import {responseIssue,type ChatInput} from "../src/lib/chat-policy";
import {budgetAdvice,type CatalogueChoice} from "../src/lib/bulbul-catalogue-dialogue";
import {managerModules,makeManagerReport,reportScopes,type ManagerState} from "../src/lib/studio-manager-policy";
import {buildGoalViews} from "../src/lib/bulbul-core-policy";
import {managerDecisions} from "../src/lib/bulbul-management";
const q=(...texts:string[]):ChatInput=>({locale:"ar",messages:texts.flatMap((content,i)=>[...(i?[{role:"assistant" as const,content:"999999 جنيه"}]:[]),{role:"user" as const,content}])});
const choices:CatalogueChoice[]=[1,2,4,6,8].map((quantity,i)=>({quantity,id:"l"+i,title:"Rental"+quantity,price:[400,750,1450,2050,2550][i],original:null,service:"location",intent:"session"}));
for(const c of choices)for(const delta of [-401,-250,-100,-50,-1,0,1,100,500,1000]){
 const budget=Math.max(1,c.price+delta);
 test("sales "+c.id+" cap "+budget,()=>{
 const reply=budgetAdvice("en",{kind:"recommend",locale:"en",intent:"session",service:"location",quantity:c.quantity,budget},[...choices,{...c,id:"x",service:"podcast",price:1,title:"Wrong"}]);
 if(delta>=0)return assert.equal(reply,null);
 assert.ok(reply);assert.ok(reply.includes(c.title)&&reply.includes((c.price-budget)+" EGP")&&!reply.includes("Wrong"));
 const below=choices.filter(x=>x.quantity<c.quantity&&x.price<=budget).at(-1);
 if(below)assert.ok(reply.includes(below.title));else assert.match(reply,/custom quote/i);
 });
}
for(const phrase of ["صباح النور","مساء الورد","سلام عليكم","أهلين","هاي","أهلا وسهلا","good morning","good evening","hello","hey","إزيك","انت عامل ايه","عرف نفسك","انت مين","who are you","شكرا","thanks","ماشي","هفكر وارجعلك","مش دلوقتي"])for(const owner of [true,false]){
 test("conversation "+phrase+" "+owner,()=>{
 const r=socialReply(q(phrase),owner);
 assert.ok(r);assert.ok(r.reply.trim());assert.deepEqual(r.actions,[]);assert.deepEqual(r.verified,[]);assert.ok(r.deterministic);
 if(/عرف|مين|who/.test(phrase))assert.match(r.reply,/بلبل|Bulbul/);
 });
}
for(const days of [0,1,2,3,4,5,6,7,8,10])for(const recent of [0,3,6,8,12]){
 test("management "+days+" / "+recent,()=>{
 const data:ManagerState={bookings:{todayCount:0,nextSevenCount:0,nextSevenHours:0,previousWeek:8,recentWeek:recent,pendingReview:0,pendingDeposit:0,stalePending:0,comparisonDays:days,elapsedMonth:recent,priorElapsedMonth:12,daysWithoutConfirmed:7},quotations:{expiring:1,expiredOpen:0,acceptedThisMonth:recent,validOpen:1}};
 const report=makeManagerReport("overview","en",["bookings","quotations"],data,new Date(),"2027-01-01");
 const decisions=managerDecisions({data,report,goals:[]},"en");
 assert.equal(report.alerts.some(x=>x.id==="monthly-slowdown"),days>=7&&recent<9);
 assert.equal(decisions.some(x=>x.id==="demand-drop"),recent<6);
 assert.ok(decisions.some(x=>x.id==="schedule-pipeline"&&x.evidence.includes("Expiring quotes: 1")));
 const goal=buildGoalViews(["quotations"],data,[{key:"accepted_quotes",target:8,version:0}],"en")[0];
 assert.equal(goal.gap,Math.max(0,8-recent));
 });
}
for(const [first,unit] of [["عايز 10 ريلز","reels_count"],["عايز لوكيشن 4 ساعات","session"],["I want 2 hours podcast","session"]])for(const [i,edit] of ["خليهم 3","خليها 5","قصدي 4","اقصد 6","make it 7","i meant 8","طب خليهم 9","لا قصدي 2","make it 10 only","خليهم 12 بس"].entries()){
 test("memory "+first+" "+edit,()=>{
 const r=chatRecommendationInput(salesDialogue(q(first,"حدي 7000",edit,"احجزلي كده")));
 assert.equal(r?.quantity,[3,5,4,6,7,8,9,2,10,12][i]);assert.equal(r.intent,unit);assert.equal(r.budget,7000);
 assert.equal(chatRecommendationInput(salesDialogue(q(first,"نغير الموضوع",edit))),null);
 });
}
for(const m of managerModules)for(const omitted of managerModules.filter(x=>x!==m)){
 test("integrity "+m+" excludes "+omitted,()=>{
 const ctl={managerEnabled:true,customerEnabled:true,managerTopics:["overview",m],customerTopics:["catalog"],modelMonthlyLimit:0,version:0};
 assert.deepEqual(reportScopes(ctl,omitted),[]);assert.deepEqual(reportScopes(ctl,"overview"),[m]);
 assert.equal(groundedShortReply("السعر ٣٠٥٠ جنيه",[{label:m,value:"3500 جنيه"}]),false);
 assert.equal(responseIssue("تم تأكيد حجزك",q("احجز")),"unverified_action");
 });
}
