import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {egyptPhone,cairoMonth,canReserve,monthlyCap,utilityRateFloor,dedupeKey,validSignature,validPrevious,messageBody,isKind,confirmationAmounts,messageKey,confirmationCanAutoSend,webhookChallenge} from "../src/lib/whatsapp-policy";
test("accept only Egyptian mobile destinations",()=>{assert.equal(egyptPhone("01012345678"),"201012345678");assert.equal(egyptPhone("+20 1012345678"),"201012345678");assert.equal(egyptPhone("00201012345678"),"201012345678");assert.equal(egyptPhone("+1 5551234567"),null);assert.equal(egyptPhone("02012345678"),null)});
test("budget refuses rates below floor and overspend",()=>{assert.equal(monthlyCap,2000000);assert.ok(canReserve(554*utilityRateFloor,utilityRateFloor));assert.equal(canReserve(555*utilityRateFloor,utilityRateFloor),false);assert.equal(canReserve(0,0),false);assert.equal(canReserve(NaN,3600),false)});
test("month is Cairo not UTC",()=>assert.equal(cairoMonth(new Date("2026-12-31T22:15:00Z")),"2027-01"));
test("message identity and exact preview",()=>{assert.equal(dedupeKey("a","b","c",["d"],""),dedupeKey("a","b","c",["d"],""));assert.notEqual(dedupeKey("a","b","c",["d"],""),dedupeKey("a","b","c",["e"],""));assert.ok(messageBody("booking_confirmed",["Ali","2026-12-24","10:00","2"]).includes("10:00"));assert.equal(isKind("constructor"),false)});
test("webhook signature and non-regressing status",()=>{const s="this is only a test secret",body='{"a":1}',sig="sha256="+createHmac("sha256",s).update(body).digest("hex");assert.ok(validSignature(body,sig,s));assert.equal(validSignature(body+" ",sig,s),false);assert.equal(validSignature(body,null,s),false);assert.ok(validPrevious.delivered.includes("sent"));assert.ok(!validPrevious.sent.includes("delivered"));assert.ok(!validPrevious.failed.includes("read"))});

test("invoice uses recorded paid not an assumed deposit",()=>{assert.deepEqual(confirmationAmounts(1450,290,0),["1450.00","290.00","0.00","1450.00"]);assert.deepEqual(confirmationAmounts(1450,290,29000),["1450.00","290.00","290.00","1160.00"]);assert.deepEqual(confirmationAmounts(0,0,0),["0.00","0.00","0.00","0.00"]);assert.throws(()=>confirmationAmounts(100,20,-1))});
test("confirmation keyed by booking, not amount or recipient",()=>{assert.equal(messageKey("booking_confirmed","b","201012345678",["A","100"],""),messageKey("booking_confirmed","b","201112345678",["A","200"],""));assert.notEqual(messageKey("booking_confirmed","b","",[],""),messageKey("booking_confirmed","c","",[],""));assert.notEqual(messageKey("booking_reminder","b","201012345678",["A"],"1"),messageKey("booking_reminder","b","201012345678",["A"],"2"))});
test("auto requires a real new confirmation, verified consent and live enable",()=>{assert.equal(confirmationCanAutoSend("live",true,true,true),true);for(const args of [["off",true,true,true],["test",true,true,true],["live",false,true,true],["live",true,false,true],["live",true,true,false]] as const)assert.equal(confirmationCanAutoSend(...args),false)});

import {whatsappConfig} from "../src/lib/whatsapp-config";
const configFixture={
 VERCEL_ENV:"production", WHATSAPP_SEND_MODE:"off", WHATSAPP_CONFIRMATIONS_AUTO:"no",
 WHATSAPP_COEXISTENCE_VERIFIED:"no", WHATSAPP_PHONE_NUMBER_ID:"123456789", WHATSAPP_WABA_ID:"987654321",
 WHATSAPP_APP_SECRET:"a-fake-unit-test-app-secret", WHATSAPP_VERIFY_TOKEN:"a-fake-unit-test-verify-token-long-enough",
 WHATSAPP_GRAPH_VERSION:"v27.0", WHATSAPP_ACCESS_TOKEN:"a-fake-unit-test-access-token", WHATSAPP_UTILITY_RATE_MICROS:"3600",
};
test("webhook-only production is explicit and never enables outgoing messages",()=>{
 const c=whatsappConfig({...configFixture,WHATSAPP_WEBHOOK_ENABLED:"yes"});
 assert.equal(c.webhookEnabled,true);assert.equal(c.mode,"off");assert.equal(c.automatic,false);
 assert.equal(whatsappConfig(configFixture).webhookEnabled,false);
 assert.equal(whatsappConfig({...configFixture,WHATSAPP_WEBHOOK_ENABLED:"yes",VERCEL_ENV:"preview"}).webhookEnabled,false);
 assert.equal(whatsappConfig({...configFixture,WHATSAPP_WEBHOOK_ENABLED:"yes",WHATSAPP_VERIFY_TOKEN:""}).webhookEnabled,false);
 assert.equal(whatsappConfig({...configFixture,WHATSAPP_WEBHOOK_ENABLED:"yes",WHATSAPP_APP_SECRET:""}).webhookEnabled,false);
 assert.equal(whatsappConfig({...configFixture,WHATSAPP_WEBHOOK_ENABLED:"yes",WHATSAPP_PHONE_NUMBER_ID:""}).webhookEnabled,false);
});
test("webhook-only verification works without a rate or access token, but cannot enable outbound",()=>{
 const c=whatsappConfig({...configFixture,WHATSAPP_WEBHOOK_ENABLED:"yes",WHATSAPP_SEND_MODE:"live",WHATSAPP_COEXISTENCE_VERIFIED:"yes",WHATSAPP_ACCESS_TOKEN:"",WHATSAPP_UTILITY_RATE_MICROS:""});
 assert.equal(c.webhookEnabled,true);assert.equal(c.mode,"off");
});
test("live and preview retain independent safeguards",()=>{
 const live={...configFixture,WHATSAPP_SEND_MODE:"live",WHATSAPP_COEXISTENCE_VERIFIED:"yes"};
 assert.equal(whatsappConfig(live).mode,"live");
 assert.equal(whatsappConfig(live).webhookEnabled,true);
 assert.equal(whatsappConfig({...live,WHATSAPP_COEXISTENCE_VERIFIED:"no"}).mode,"off");
 assert.equal(whatsappConfig({...live,WHATSAPP_UTILITY_RATE_MICROS:""}).mode,"off");
 assert.equal(whatsappConfig({...live,WHATSAPP_UTILITY_RATE_MICROS:"0"}).mode,"off");
 assert.equal(whatsappConfig({...live,WHATSAPP_UTILITY_RATE_MICROS:"2000001"}).mode,"off");
 assert.equal(whatsappConfig({...live,VERCEL_ENV:"preview"}).mode,"off");
 const preview={...configFixture,VERCEL_ENV:"preview",WHATSAPP_SEND_MODE:"test",WHATSAPP_TEST_RECIPIENT:"201012345678"};
 assert.equal(whatsappConfig(preview).mode,"test");
 assert.equal(whatsappConfig(preview).webhookEnabled,true);
 assert.equal(whatsappConfig({...preview,VERCEL_ENV:"production"}).mode,"off");
});
test("handshake accepts only exact token and valid single challenge",()=>{
 const token=configFixture.WHATSAPP_VERIFY_TOKEN;
 const p=new URLSearchParams({"hub.mode":"subscribe","hub.verify_token":token,"hub.challenge":"123456789"});
 assert.equal(webhookChallenge(p,true,token),"123456789");
 assert.equal(webhookChallenge(p,false,token),null);
 assert.equal(webhookChallenge(p,true,"a".repeat(32)),null);
 assert.equal(webhookChallenge(p,true,""),null);
 for(const [key,value] of [["hub.mode","other"],["hub.verify_token","bad"],["hub.challenge","<script>"],["hub.challenge","1".repeat(101)]]){
  const q=new URLSearchParams(p);q.set(key,value);assert.equal(webhookChallenge(q,true,token),null);
 }
 const q=new URLSearchParams(p);q.append("hub.verify_token",token);assert.equal(webhookChallenge(q,true,token),null);
});
test("monthly reservation permits exact cap only and includes every reserved attempt",()=>{
 assert.equal(canReserve(monthlyCap-utilityRateFloor,utilityRateFloor),true);
 assert.equal(canReserve(monthlyCap-utilityRateFloor+1,utilityRateFloor),false);
 assert.equal(canReserve(monthlyCap,utilityRateFloor),false);
 assert.equal(canReserve(-1,utilityRateFloor),false);
 assert.equal(canReserve(0,utilityRateFloor+0.5),false);
});
