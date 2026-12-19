import test from "node:test";
import assert from "node:assert/strict";
import {reportWindow,ratio,netCents,balanceCents,eventName} from "../src/lib/admin-insights";
test("report excludes today and covers exactly selected completed calendar days",()=>{
 assert.deepEqual(reportWindow("2026-12-20",7),{start:"2026-12-13",end:"2026-12-20"});
 assert.deepEqual(reportWindow("2026-01-03",7),{start:"2025-12-27",end:"2026-01-03"});
});
test("empty denominators are unknown, not a misleading zero percent",()=>{
 assert.equal(ratio(0,0),null);assert.equal(ratio(0,31),0);assert.equal(ratio(1,3),33.3);
});
test("recorded ledger distinguishes payments, refunds and unknown kinds",()=>{
 const paid=netCents([{kind:"payment",amountCents:120000},{kind:"refund",amountCents:10000},{kind:"other",amountCents:50000}]);
 assert.equal(paid,110000);assert.equal(balanceCents(1500,paid),40000);assert.equal(balanceCents(500,paid),0);
});
test("staff activity labels work without exposing account records",()=>{
 assert.equal(eventName("booking.confirmed",false),"Confirmed booking");assert.equal(eventName("editing.delivered",true),"تسليم المونتاج");assert.equal(eventName("unknown.event",true),"unknown.event");
});
