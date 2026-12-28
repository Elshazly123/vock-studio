import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {egyptPhone,cairoMonth,canReserve,monthlyCap,utilityRateFloor,dedupeKey,validSignature,validPrevious,messageBody,isKind,confirmationAmounts,messageKey,confirmationCanAutoSend,productionTestAllowed,productionTestParams,templates,productionPermissionRetryAllowed,productionPermissionRetryKey,safeProviderSubcode,deliveryErrorCode,productionDiagnosticRetryAllowed,productionDiagnosticRetryKey} from "../src/lib/whatsapp-policy";
test("accept only Egyptian mobile destinations",()=>{assert.equal(egyptPhone("01012345678"),"201012345678");assert.equal(egyptPhone("+20 1012345678"),"201012345678");assert.equal(egyptPhone("00201012345678"),"201012345678");assert.equal(egyptPhone("+1 5551234567"),null);assert.equal(egyptPhone("02012345678"),null)});
test("budget refuses rates below floor and overspend",()=>{assert.equal(monthlyCap,2000000);assert.ok(canReserve(554*utilityRateFloor,utilityRateFloor));assert.equal(canReserve(555*utilityRateFloor,utilityRateFloor),false);assert.equal(canReserve(0,0),false);assert.equal(canReserve(NaN,3600),false)});
test("month is Cairo not UTC",()=>assert.equal(cairoMonth(new Date("2026-12-31T22:15:00Z")),"2027-01"));
test("message identity and exact preview",()=>{assert.equal(dedupeKey("a","b","c",["d"],""),dedupeKey("a","b","c",["d"],""));assert.notEqual(dedupeKey("a","b","c",["d"],""),dedupeKey("a","b","c",["e"],""));assert.ok(messageBody("booking_confirmed",["Ali","2026-12-24","10:00","2"]).includes("10:00"));assert.equal(isKind("constructor"),false)});
test("webhook signature and non-regressing status",()=>{const s="this is only a test secret",body='{"a":1}',sig="sha256="+createHmac("sha256",s).update(body).digest("hex");assert.ok(validSignature(body,sig,s));assert.equal(validSignature(body+" ",sig,s),false);assert.equal(validSignature(body,null,s),false);assert.ok(validPrevious.delivered.includes("sent"));assert.ok(!validPrevious.sent.includes("delivered"));assert.ok(!validPrevious.failed.includes("read"))});

test("invoice uses recorded paid not an assumed deposit",()=>{assert.deepEqual(confirmationAmounts(1450,290,0),["1450.00","290.00","0.00","1450.00"]);assert.deepEqual(confirmationAmounts(1450,290,29000),["1450.00","290.00","290.00","1160.00"]);assert.deepEqual(confirmationAmounts(0,0,0),["0.00","0.00","0.00","0.00"]);assert.throws(()=>confirmationAmounts(100,20,-1))});
test("confirmation keyed by booking, not amount or recipient",()=>{assert.equal(messageKey("booking_confirmed","b","201012345678",["A","100"],""),messageKey("booking_confirmed","b","201112345678",["A","200"],""));assert.notEqual(messageKey("booking_confirmed","b","",[],""),messageKey("booking_confirmed","c","",[],""));assert.notEqual(messageKey("booking_reminder","b","201012345678",["A"],"1"),messageKey("booking_reminder","b","201012345678",["A"],"2"))});
test("auto requires a real new confirmation, verified consent and live enable",()=>{assert.equal(confirmationCanAutoSend("live",true,true,true),true);for(const args of [["off",true,true,true],["test",true,true,true],["live",false,true,true],["live",true,false,true],["live",true,true,false]] as const)assert.equal(confirmationCanAutoSend(args[0],args[1],args[2],args[3]),false)});

test("production test is one synthetic attempt only, no client or template override",()=>{
 const phone="201012345678";
 const v={kind:"production_test",id:"one-time",phone,template:templates.booking_confirmed.name,params:[...productionTestParams],lang:"ar",scope:"",expectedBody:templates.booking_confirmed.body,consentSource:"test_owner"};
 assert.equal(v.params.length,11);
 assert.equal(v.params.slice(7).every(x=>x==="0.00"),true);
 assert.ok(messageBody("booking_confirmed",productionTestParams).includes("لا يوجد حجز"));
 assert.equal(productionTestAllowed("production_test",phone,v),true);
 for(const change of [{phone:"201112345678"},{kind:"booking_confirmed"},{id:"real"},{template:"other"},{params:["customer"]},{expectedBody:"different"},{scope:"retry"},{consentSource:"booking_consent"}])assert.equal(productionTestAllowed("production_test",phone,{...v,...change}),false);
 assert.equal(productionTestAllowed("live",phone,v),false);
 assert.equal(productionTestAllowed("test",phone,v),false);
 assert.equal(confirmationCanAutoSend("production_test",true,true,true),false);
 assert.equal(messageKey("production_test","a",phone,v.params,""),messageKey("production_test","b","201112345678",["anything"],"retry"));
 assert.equal(canReserve(499*4000,4000),true);assert.equal(canReserve(500*4000,4000),false);
});

test("permission retry is explicit, isolated, restricted to definite code 10, and has a single distinct key",()=>{
 const phone="201012345678",template=templates.booking_confirmed.name;
 const p={status:"rejected",errorCode:"10",recipient:phone,templateName:template};
 assert.equal(productionPermissionRetryAllowed("production_test",true,p,phone,template),true);
 for(const change of [{status:"unknown"},{status:"accepted"},{status:"failed"},{errorCode:"190"},{errorCode:"10/1"},{recipient:"201112345678"},{templateName:"other"}])assert.equal(productionPermissionRetryAllowed("production_test",true,{...p,...change},phone,template),false);
 assert.equal(productionPermissionRetryAllowed("production_test",false,p,phone,template),false);
 assert.equal(productionPermissionRetryAllowed("live",true,p,phone,template),false);
 assert.equal(productionPermissionRetryAllowed("production_test",true,null,phone,template),false);
 assert.notEqual(productionPermissionRetryKey(),messageKey("production_test","one-time",phone,[],""));
 assert.equal(productionPermissionRetryKey(),productionPermissionRetryKey());
 assert.equal(safeProviderSubcode(2018336),"2018336");
 for(const v of ["secret",NaN,0,-10,1.2,10**12])assert.equal(safeProviderSubcode(v),undefined);
});

test("delivery failure code retains numeric metadata only",()=>{
 assert.equal(deliveryErrorCode([{code:131026,title:"do not store",error_data:{details:"private"}}]),"131026");
 assert.equal(deliveryErrorCode([{code:131042,error_subcode:2494010,message:"do not store"}]),"131042/2494010");
 assert.equal(deliveryErrorCode([{code:"token"},null,{code:131000,error_subcode:"private"}]),"131000");
 for(const errors of [undefined,null,[],{},[{code:"131026"}],[{code:-1}],[{code:NaN}],[{code:1.5}],[{code:1e12}]])assert.equal(deliveryErrorCode(errors),undefined);
 assert.equal(deliveryErrorCode([{code:131000},{code:131026}]),"131000");
});

test("one delivery diagnostic requires the original permission rejection and exact failed accepted retry without code",()=>{
 const phone="201012345678",template=templates.booking_confirmed.name;
 const first={status:"rejected",errorCode:"10",recipient:phone,templateName:template,metaId:null};
 const retry={status:"failed",errorCode:null,recipient:phone,templateName:template,metaId:"wamid.TEST_1"};
 assert.equal(productionDiagnosticRetryAllowed("production_test",true,first,retry,phone,template),true);
 for(const mode of ["off","test","live"])assert.equal(productionDiagnosticRetryAllowed(mode,true,first,retry,phone,template),false);
 assert.equal(productionDiagnosticRetryAllowed("production_test",false,first,retry,phone,template),false);
 for(const change of [{status:"accepted"},{status:"sent"},{status:"unknown"},{status:"delivered"},{status:"read"},{status:"rejected"},{errorCode:"131026"},{metaId:null},{metaId:"invalid"},{recipient:"201112345678"},{templateName:"other"}])assert.equal(productionDiagnosticRetryAllowed("production_test",true,first,{...retry,...change},phone,template),false);
 for(const change of [{status:"failed"},{errorCode:"190"},{metaId:"wamid.WRONG"},{recipient:"201112345678"},{templateName:"other"}])assert.equal(productionDiagnosticRetryAllowed("production_test",true,{...first,...change},retry,phone,template),false);
 assert.equal(productionDiagnosticRetryAllowed("production_test",true,null,retry,phone,template),false);
 assert.equal(productionDiagnosticRetryAllowed("production_test",true,first,null,phone,template),false);
 assert.notEqual(productionDiagnosticRetryKey(),productionPermissionRetryKey());
 assert.notEqual(productionDiagnosticRetryKey(),messageKey("production_test","one-time",phone,[],""));
 assert.equal(productionDiagnosticRetryKey(),productionDiagnosticRetryKey());
});
