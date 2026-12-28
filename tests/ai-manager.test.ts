import assert from "node:assert/strict";
import test from "node:test";
import {canUseAiManager,canAnalyzeTopic,managerScope,managerModelReady,managerInsights,projectModelFacts,type ManagerSnapshot} from "../src/lib/ai-manager-policy";
const staff={isOwner:false,canTeam:false,canBookings:true,canQuotations:false};
const manager={...staff,canTeam:true};
const owner={...manager,isOwner:true};
const snapshot:ManagerSnapshot={asOf:"2026-12-29T00:00:00Z",day:"2026-12-29",month:"2026-12",operations:{todayConfirmed:1,nextSevenConfirmed:2,nextSevenHours:4,monthConfirmed:3,monthHours:7,pendingReview:2,activeDeposits:1,dueFollowups:1,dueEdits:3,recentRequests:5,previousRequests:10,rebookCandidates:1}};
test("only owner and explicit team/booking managers can view AI manager",()=>{
 assert.equal(canUseAiManager(null),false);
 assert.equal(canUseAiManager(staff),false);
 assert.equal(canUseAiManager({...manager,canBookings:false}),false);
 assert.equal(canUseAiManager(manager),true);assert.equal(canUseAiManager(owner),true);
 assert.deepEqual(managerScope(manager),{operations:true,quotations:false,owner:false});
});
test("AI topics enforce the caller's permissions",()=>{
 assert.equal(canAnalyzeTopic(staff,"brief"),false);
 assert.equal(canAnalyzeTopic(manager,"brief"),true);
 assert.equal(canAnalyzeTopic(manager,"system"),false);
 assert.equal(canAnalyzeTopic(manager,"quotes"),false);
 assert.equal(canAnalyzeTopic({...manager,canQuotations:true},"quotes"),true);
 assert.equal(canAnalyzeTopic(owner,"system"),true);
 assert.equal(canAnalyzeTopic(owner,"raw SQL"),false);
 assert.equal(canAnalyzeTopic(owner,{}),false);
});
test("model remains off outside the opted-in production runtime",()=>{
 assert.equal(managerModelReady({VERCEL_ENV:"preview",AI_MANAGER_MODE:"live",VERCEL_OIDC_TOKEN:"synthetic"}),false);
 assert.equal(managerModelReady({VERCEL_ENV:"production",AI_MANAGER_MODE:"live"}),false);
 assert.equal(managerModelReady({VERCEL_ENV:"production",VERCEL_OIDC_TOKEN:"synthetic"}),false);
 assert.equal(managerModelReady({VERCEL_ENV:"production",AI_MANAGER_MODE:"live",VERCEL_OIDC_TOKEN:"synthetic"}),true);
});
test("priorities reflect actual counts and link to existing read-only review surfaces",()=>{
 const alerts=managerInsights(snapshot);assert.equal(alerts[0].level,"urgent");
 assert.ok(alerts.some(x=>x.href.includes("task=review")&&x.detail[0].includes("2")));
 assert.ok(alerts.some(x=>x.href.includes("jobs")&&x.detail[0].includes("3")));
 assert.ok(alerts.some(x=>x.title[1]==="Requests below prior period"&&x.detail[1].includes("5 vs 10")));
 assert.ok(alerts.some(x=>x.title[1]==="Possible repeat bookings"));
 assert.ok(!alerts.some(x=>x.href.includes("whatsapp")));
});
test("model facts are scoped aggregate JSON and never include owner data for booking-specific topics",()=>{
 const facts=JSON.parse(projectModelFacts(snapshot,"brief"));assert.deepEqual(facts.operations,snapshot.operations);
 assert.equal("owner" in facts,false);assert.equal("quotations" in facts,false);
 const s={...snapshot,quotations:{open:3,expiring:1,acceptedMonth:1}};
 assert.equal("quotations" in JSON.parse(projectModelFacts(s,"clients")),false);
 assert.equal(JSON.parse(projectModelFacts(s,"quotes")).quotations.open,3);
 const o={...s,owner:{finance:{monthCashBookingCents:20,recordedNetCents:10,outstandingCents:10},system:{incidentHits:1,criticalHits:1,errorHits:0,warningHits:0,confirmedAutomatic:true,failedConfirmations:0,uncertainConfirmations:0,reviewJobs:0,estimatedMicros:0,limitMicros:2000000},conversion:{visits:0,confirmedVisits:0}}};
 assert.equal("owner" in JSON.parse(projectModelFacts(o,"bookings")),false);
 assert.equal("finance" in JSON.parse(projectModelFacts(o,"system")),false);
 assert.equal(JSON.parse(projectModelFacts(o,"brief")).owner.finance.outstandingCents,10);
});
