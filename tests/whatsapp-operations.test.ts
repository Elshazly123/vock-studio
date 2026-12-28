import test from "node:test";
import assert from "node:assert/strict";
import {simulationCases,simulateConfirmation,templatePreviews,templateKinds,classifyTemplate,checkTemplateHealth,reconcileExpiredJob,ledgerFilters,reportMonth,bookingTimeline,costCsv} from "../src/lib/whatsapp-operations";
import {templates} from "../src/lib/whatsapp-policy";
import {jobLeaseMs,jobMaxAgeMs} from "../src/lib/whatsapp-manager-policy";
const now=new Date("2026-12-28T12:00:00Z");
test("offline simulation demonstrates only the happy path and never reserves cost or contacts Meta",()=>{
 for(const [kind] of simulationCases){
  const result=simulateConfirmation(kind)!;
  assert.equal(result.eligible,kind==="ready");
  assert.equal(result.actualCostMicros,0);assert.equal(result.providerRequests,0);assert.equal(result.ledgerWrites,0);
  assert.match(result.body,/اختبار/);
 }
 assert.equal(simulateConfirmation("__proto__"),null);
});
test("every supported template is previewed with fictional values and confirmation is the only automatic kind",()=>{
 const previews=templatePreviews();
 assert.equal(previews.length,templateKinds.length);
 assert.deepEqual(previews.filter(x=>x.automatic).map(x=>x.kind),["booking_confirmed"]);
 assert.ok(previews.find(x=>x.kind==="quotation")?.blocked);
 for(const p of previews)assert.doesNotMatch(p.body,/\{\{\d+\}\}/);
});
test("template health requires exact approved Arabic utility body and no extra components",()=>{
 const kind="booking_confirmed",t={name:templates[kind].name,status:"APPROVED",language:"ar",category:"UTILITY",components:[{type:"BODY",text:templates[kind].body}]};
 assert.equal(classifyTemplate(kind,{data:[t]}),"ready");
 assert.equal(classifyTemplate(kind,{data:[{...t,status:"PAUSED"}]}),"unapproved");
 assert.equal(classifyTemplate(kind,{data:[{...t,language:"en"}]}),"missing");
 for(const changed of [{...t,category:"MARKETING"},{...t,components:[{type:"BODY",text:"wrong"}]},{...t,components:[...t.components,{type:"HEADER"}]}])assert.equal(classifyTemplate(kind,{data:[changed]}),"mismatch");
 assert.equal(classifyTemplate(kind,{data:null}),"unavailable");
});
test("health makes only bounded read-only template GETs and never exposes raw token or provider errors",async()=>{
 const urls:string[]=[],token="X".repeat(32);
 const result=await checkTemplateHealth({version:"v24.0",wabaId:"123",accessToken:token},async(input,init)=>{
  const url=new URL(String(input));urls.push(url.toString());
  assert.equal(url.origin,"https://graph.facebook.com");assert.equal(url.pathname,"/v24.0/123/message_templates");
  assert.equal(init?.method,"GET");assert.equal(init?.redirect,"error");assert.equal(init?.body,undefined);
  assert.equal(url.searchParams.has("access_token"),false);
  return new Response(JSON.stringify({error:{code:190,message:token}}),{status:403});
 });
 assert.equal(urls.length,templateKinds.length);assert.ok(result.every(r=>r.state==="unavailable"&&r.code==="190"));
 assert.doesNotMatch(JSON.stringify(result),new RegExp(token));
});
test("invalid health configuration fails closed without making a single request",async()=>{
 const result=await checkTemplateHealth({version:"v24.0/evil",wabaId:"123",accessToken:"x".repeat(40)},async()=>{assert.fail("unexpected request")});
 assert.ok(result.every(r=>r.state==="unavailable"));
});
test("stale queue reconciliation never returns a queued or processing state",()=>{
 const job={state:"processing",createdAt:now,updatedAt:new Date(now.getTime()-jobLeaseMs)};
 for(const status of [null,"reserved","unknown","rejected","failed","accepted","sent","delivered","read"]){
  const result=reconcileExpiredJob(job,status,now)!;
  assert.notEqual(result.state,"queued");assert.notEqual(result.state,"processing");
  assert.equal(result.state,["accepted","sent","delivered","read"].includes(status??"")?"submitted":"review");
 }
 assert.equal(reconcileExpiredJob({...job,updatedAt:now},null,now),null);
 assert.equal(reconcileExpiredJob({...job,state:"review"},null,now),null);
 assert.deepEqual(reconcileExpiredJob({...job,createdAt:new Date(now.getTime()-jobMaxAgeMs)},null,now),{state:"skipped",reason:"expired"});
});
test("filters accept validated month, kind, status, booking id and exactly four digits only",()=>{
 assert.equal(reportMonth("2027-01",now),"2026-12");
 assert.equal(reportMonth("2026-00",now),"2026-12");
 assert.deepEqual(ledgerFilters({month:"2026-11",status:"delivered",kind:"booking_confirmed",booking:"book-1",last4:"1234"},now),{month:"2026-11",status:"delivered",kind:"booking_confirmed",booking:"book-1",last4:"1234"});
 assert.deepEqual(ledgerFilters({month:"=1+2",status:"__proto__",kind:"garbage",booking:"a/b",last4:"01000000000"},now),{month:"2026-12",status:undefined,kind:undefined,booking:undefined,last4:undefined});
});
test("booking timeline reports actual known timestamps and excludes unrelated message kinds",()=>{
 const earlier=new Date(now.getTime()-1000),job={state:"review",reason:"lease",createdAt:earlier,updatedAt:now};
 const row={id:"test",kind:"booking_confirmed",status:"failed",errorCode:"raw_secret",createdAt:earlier,updatedAt:now};
 const timeline=bookingTimeline(job,[row,{...row,id:"quote",kind:"quotation"}]);
 assert.equal(timeline.length,4);assert.equal(timeline[0].at,now.toISOString());
 assert.doesNotMatch(JSON.stringify(timeline),/raw_secret|quote/);
});
test("cost export contains only known aggregate labels, USD estimate and counts (no customer data)",()=>{
 const csv=costCsv("2026-12",[{kind:"booking_confirmed",status:"accepted",count:2,micros:8000},{kind:"=1+1",status:"failed",count:1,micros:4000},{kind:"test",status:"unknown",count:-1,micros:0}]);
 assert.equal(csv,"month,kind,status,attempts,estimated_usd\r\n2026-12,booking_confirmed,accepted,2,0.008000\r\n");
});
