import test from "node:test";
import assert from "node:assert/strict";
import {makeManagerReport,reportScopes,rate,comparisonEligible,loadScopedManagerData,managerModules,type ManagerData} from "../src/lib/studio-manager-policy";
import type {Control} from "../src/lib/ai-foundation-policy";
const ctl:Control={managerEnabled:true,customerEnabled:true,managerTopics:["overview",...managerModules],customerTopics:["catalog"],modelMonthlyLimit:0,version:1};
const now=new Date("2026-12-27T10:00:00Z"),day="2026-12-27";
const sample:ManagerData={
 bookings:{todayCount:2,nextSevenCount:4,nextSevenHours:7,previousWeek:10,recentWeek:5,pendingReview:3,pendingDeposit:2,stalePending:1},
 finance:{monthSessions:8,monthValue:9000,pastDueCount:2,pastDueAmount:1400,bookingReceived:5000,bookingRefunded:300,walletReceived:1000,walletRefunded:100},
 quotations:{validOpen:5,expiring:2,expiredOpen:3,acceptedThisMonth:2},
 editing:{leadToday:1,leadLate:2,leadUnassigned:1,editToday:2,editLate:1,editUnassigned:1},
 marketing:{visits:50,opened:20,converted:5,priorVisits:40,priorConverted:8,assistantVisits:12,assistantResults:5,assistantBookingClicks:4,assistantQuoteClicks:2,assistantConfirmedVisits:1},
 health:{hits:4,operations:2}
};
const report=(s:Partial<ManagerData>=sample,scopes=managerModules as readonly (typeof managerModules)[number][])=>makeManagerReport("overview","en",scopes,s,now,day);
test("overview respects per-module permissions and manager switch",()=>{
 assert.deepEqual(reportScopes(ctl,"overview"),[...managerModules]);
 const restricted={...ctl,managerTopics:["overview","bookings"]};
 assert.deepEqual(reportScopes(restricted,"overview"),["bookings"]);assert.deepEqual(reportScopes(restricted,"finance"),[]);
 assert.deepEqual(reportScopes({...ctl,managerEnabled:false},"overview"),[]);
 assert.deepEqual(reportScopes({...ctl,managerTopics:["overview"]},"overview"),[]);
 const r=report(sample,reportScopes(restricted,"overview"));assert.deepEqual(r.sections.map(s=>s.module),["bookings"]);assert.ok(r.alerts.every(a=>a.module==="bookings"));
 assert.ok(!JSON.stringify(r).includes("1400"));assert.equal(r.modelCalls,0);
});
test("data loader calls only permitted modules and missing data remains unavailable",async()=>{
 const called:string[]=[];
 const readers={
 bookings:async()=>{called.push("bookings");return sample.bookings},
 finance:async()=>{called.push("finance");return sample.finance},
 quotations:async()=>{called.push("quotations");return sample.quotations},
 editing:async()=>{called.push("editing");throw Error("temporary failure")},
 marketing:async()=>{called.push("marketing");return sample.marketing},
 health:async()=>{called.push("health");return sample.health}
 };
 const data=await loadScopedManagerData(["bookings","editing"],null,readers);
 assert.deepEqual(called,["bookings","editing"]);assert.equal(data.finance,undefined);assert.equal(data.editing,undefined);
 const r=report(data,["bookings","editing"]);assert.deepEqual(r.unavailable,["editing"]);assert.ok(!r.alerts.some(a=>a.module==="editing"));
});
test("manager priorities high then today then monitor and links are fixed internal routes",()=>{
 const r=report();assert.equal(r.sections.length,6);assert.equal(r.alerts[0].severity,"urgent");assert.ok(r.alerts.some(a=>a.id==="past-balances"));assert.ok(r.alerts.some(a=>a.id==="editing-late"));assert.ok(r.alerts.some(a=>a.id==="quote-expiry"));
 const rank={urgent:0,today:1,watch:2};assert.deepEqual(r.alerts.map(a=>rank[a.severity]),r.alerts.map(a=>rank[a.severity]).sort((a,b)=>a-b));
 assert.ok(r.alerts.every(a=>a.href.startsWith("/admin")));assert.equal(r.mode,"local");
});
test("recorded cash separates session values and refund-adjusted movement",()=>{
 const s=report().sections.find(s=>s.module==="finance")!;
 assert.equal(s.metrics.find(m=>m.label==="Net recorded cash this month")?.value,new Intl.NumberFormat("en-EG").format(5600)+" EGP");
 assert.equal(s.metrics.find(m=>m.label==="Session value this month")?.value,new Intl.NumberFormat("en-EG").format(9000)+" EGP");
 assert.match(s.description,/not profit/);assert.match(s.description,/exclude hours-credit/);
 const negative=report({...sample,finance:{...sample.finance,bookingReceived:0,walletReceived:0,bookingRefunded:100,walletRefunded:50}}).sections.find(s=>s.module==="finance")!;
 assert.equal(negative.metrics.find(m=>m.label==="Net recorded cash this month")?.value,"-150 EGP");
});
test("no sample is not zero; limited comparisons never produce conversion drop alert",()=>{
 assert.equal(rate(0,0),null);assert.equal(rate(0,10),0);assert.equal(comparisonEligible(19,100),false);
 const r=report({...sample,marketing:{...sample.marketing,visits:0,opened:0,converted:0,priorVisits:30,priorConverted:15}});
 assert.ok(r.alerts.some(a=>a.id==="tracking-sample"));assert.ok(!r.alerts.some(a=>a.id==="conversion-drop"));
 assert.equal(r.sections.find(s=>s.module==="marketing")!.metrics.find(m=>m.label==="Confirmed-booking linked visit rate")!.value,"No sample");
});
test("valid comparison and no overstatement of source data",()=>{
 const r=report();assert.ok(r.alerts.some(a=>a.id==="conversion-drop"));
 assert.match(r.sections.find(s=>s.module==="marketing")!.description,/not causal/);
 assert.match(r.sections.find(s=>s.module==="health")!.description,/zero does not prove/i);
});
test("failed or invalid module has no misleading zero or recommendation",()=>{
 const r=report({...sample,bookings:{...sample.bookings,todayCount:NaN},finance:undefined});
 assert.deepEqual(r.unavailable,["bookings","finance"]);assert.ok(!r.sections.some(s=>s.module==="finance"||s.module==="bookings"));assert.ok(!r.alerts.some(a=>a.module==="finance"||a.module==="bookings"));
});
test("Arabic report and no urgency for zero observations",()=>{
 const r=makeManagerReport("overview","ar",["health"],{health:{hits:0,operations:0}},now,day);
 assert.equal(r.alerts.length,0);assert.match(r.sections[0].title,/الأعطال/);assert.equal(r.asOf,now.toISOString());
});

test("assistant linked bookings are not promoted to causal conversions",()=>{const m=report().sections.find(s=>s.module==="marketing")!;assert.equal(m.metrics.find(x=>x.label==="Assistant visits with confirmed booking")?.value,"1");assert.match(m.description,/not prove/);});
