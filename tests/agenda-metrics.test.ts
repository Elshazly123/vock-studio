import test from "node:test";
import assert from "node:assert/strict";
import {sessionMetrics,nextDay} from "../src/lib/agenda-metrics";
const row={status:"confirmed",tierHours:2,price:400,net:200,due:200,category:{label:"Reels"},set:{name:"Library"}};
test("calendar rolls from December to the next year",()=>assert.equal(nextDay("2026-12-31",1),"2027-01-01"));
test("alternatives include leap day",()=>assert.equal(nextDay("2028-02-28",1),"2028-02-29"));
test("unconfirmed and cancelled requests do not drive utilization",()=>{
 const result=sessionMetrics([row,...["pending_verification","pending_deposit","cancelled"].map(status=>({...row,status,set:{name:"White"}}))]);
 assert.deepEqual(result,{hours:2,count:1,service:"Reels",location:"Library"});
});
test("empty dashboard reports no preference",()=>assert.equal(sessionMetrics([]).service,"—"));
