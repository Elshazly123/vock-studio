import test from "node:test";
import assert from "node:assert/strict";
import {whatsappConfig} from "../src/lib/whatsapp-config";
const prod: NodeJS.ProcessEnv={
 NODE_ENV:"test",
 VERCEL_ENV:"production", WHATSAPP_SEND_MODE:"off", WHATSAPP_CONFIRMATIONS_AUTO:"no",
 WHATSAPP_COEXISTENCE_VERIFIED:"yes", WHATSAPP_WEBHOOK_ENABLED:"yes",
 WHATSAPP_PHONE_NUMBER_ID:"111111", WHATSAPP_WABA_ID:"222222",
 WHATSAPP_VERIFY_TOKEN:"test-verification-token-012345", WHATSAPP_APP_SECRET:"test-app-secret-012345"
};
test("verified production webhook can receive while sending remains off and no rate or token is configured",()=>{
 const c=whatsappConfig(prod);assert.equal(c.webhookEnabled,true);assert.equal(c.mode,"off");assert.equal(c.automatic,false);
});
test("receive-only webhook fails closed without explicit enablement, coexistence, credentials or production",()=>{
 for(const override of [{WHATSAPP_WEBHOOK_ENABLED:"no"},{WHATSAPP_COEXISTENCE_VERIFIED:"no"},{VERCEL_ENV:"preview"},{WHATSAPP_VERIFY_TOKEN:"short"},{WHATSAPP_APP_SECRET:""},{WHATSAPP_WABA_ID:""},{WHATSAPP_PHONE_NUMBER_ID:"invalid"}]){
 const c=whatsappConfig({...prod,...override});assert.equal(c.webhookEnabled,false,JSON.stringify(override));assert.equal(c.mode,"off");
 }
});
const full={...prod,WHATSAPP_ACCESS_TOKEN:"test-access-token-0123456789",WHATSAPP_GRAPH_VERSION:"v27.0",WHATSAPP_UTILITY_RATE_MICROS:"3600"};
test("receiving does not bypass send gates or price floor",()=>{
 for(const override of [{WHATSAPP_SEND_MODE:"off"},{WHATSAPP_SEND_MODE:"live",WHATSAPP_UTILITY_RATE_MICROS:""},{WHATSAPP_SEND_MODE:"live",WHATSAPP_ACCESS_TOKEN:""},{WHATSAPP_SEND_MODE:"live",WHATSAPP_COEXISTENCE_VERIFIED:"no"},{WHATSAPP_SEND_MODE:"live",VERCEL_ENV:"preview"}]){
 assert.equal(whatsappConfig({...full,...override}).mode,"off");
 }
 const c=whatsappConfig({...full,WHATSAPP_SEND_MODE:"live",WHATSAPP_WEBHOOK_ENABLED:"no"});assert.equal(c.mode,"live");assert.equal(c.webhookEnabled,true);
});
test("existing preview test mode still requires its own valid credentials and test recipient",()=>{
 const preview={...full,VERCEL_ENV:"preview",WHATSAPP_SEND_MODE:"test",WHATSAPP_COEXISTENCE_VERIFIED:"no",WHATSAPP_WEBHOOK_ENABLED:"no"};
 assert.equal(whatsappConfig(preview).mode,"off");assert.equal(whatsappConfig(preview).webhookEnabled,false);
 const c=whatsappConfig({...preview,WHATSAPP_TEST_RECIPIENT:"01012345678"});assert.equal(c.mode,"test");assert.equal(c.webhookEnabled,true);
});

test("one-time production test requires verified coexistence and a separate owner destination, rate buffer and automatic off",()=>{
 const probe={...full,WHATSAPP_SEND_MODE:"production_test",WHATSAPP_UTILITY_RATE_MICROS:"4000",WHATSAPP_PRODUCTION_TEST_RECIPIENT:"01012345678"};
 const c=whatsappConfig(probe);assert.equal(c.mode,"production_test");assert.equal(c.automatic,false);assert.equal(c.testRecipient,"201012345678");assert.equal(c.rate,4000);
 for(const override of [{WHATSAPP_CONFIRMATIONS_AUTO:"yes"},{WHATSAPP_WEBHOOK_ENABLED:"no"},{WHATSAPP_COEXISTENCE_VERIFIED:"no"},{VERCEL_ENV:"preview"},{WHATSAPP_PRODUCTION_TEST_RECIPIENT:""},{WHATSAPP_PRODUCTION_TEST_RECIPIENT:"other"},{WHATSAPP_ACCESS_TOKEN:""},{WHATSAPP_UTILITY_RATE_MICROS:"3600"}]){
  const d=whatsappConfig({...probe,...override,WHATSAPP_TEST_RECIPIENT:"01012345678"});assert.equal(d.mode,"off",JSON.stringify(override));assert.equal(d.automatic,false);
 }
});

test("production permission retry is not enabled by default or any other mode",()=>{
 const probe={...full,WHATSAPP_SEND_MODE:"production_test",WHATSAPP_UTILITY_RATE_MICROS:"4000",WHATSAPP_PRODUCTION_TEST_RECIPIENT:"01012345678"};
 assert.equal(whatsappConfig(probe).productionPermissionRetry,false);
 const retry={...probe,WHATSAPP_PRODUCTION_TEST_PERMISSION_RETRY:"yes"};
 assert.equal(whatsappConfig(retry).productionPermissionRetry,true);
 for(const mode of ["off","live","test"])assert.equal(whatsappConfig({...retry,WHATSAPP_SEND_MODE:mode}).productionPermissionRetry,false);
 assert.equal(whatsappConfig({...retry,WHATSAPP_CONFIRMATIONS_AUTO:"yes"}).productionPermissionRetry,false);
});

test("diagnostic retry needs explicit production test and overrides permission retry without enabling auto send",()=>{
 const probe={...full,WHATSAPP_SEND_MODE:"production_test",WHATSAPP_UTILITY_RATE_MICROS:"4000",WHATSAPP_PRODUCTION_TEST_RECIPIENT:"01012345678",WHATSAPP_PRODUCTION_TEST_PERMISSION_RETRY:"yes"};
 assert.equal(whatsappConfig(probe).productionDiagnosticRetry,false);
 const diagnostic={...probe,WHATSAPP_PRODUCTION_TEST_DIAGNOSTIC_RETRY:"yes"};
 const state=whatsappConfig(diagnostic);assert.equal(state.productionDiagnosticRetry,true);assert.equal(state.productionPermissionRetry,false);assert.equal(state.automatic,false);
 for(const override of [{WHATSAPP_SEND_MODE:"off"},{WHATSAPP_SEND_MODE:"live"},{WHATSAPP_SEND_MODE:"test"},{VERCEL_ENV:"preview"},{WHATSAPP_CONFIRMATIONS_AUTO:"yes"},{WHATSAPP_WEBHOOK_ENABLED:"no"},{WHATSAPP_PRODUCTION_TEST_RECIPIENT:""},{WHATSAPP_UTILITY_RATE_MICROS:"3600"}])assert.equal(whatsappConfig({...diagnostic,...override}).productionDiagnosticRetry,false);
});
