import test from "node:test";
import assert from "node:assert/strict";
import {defaultWhatsAppControl,validControl,controlAllows,budgetAllows,consentFields,boundConsent,canReviewRetry,canRecoverLease,jobIsFresh,presentationStatus,jobLeaseMs,jobMaxAgeMs,retryDelayMs,safeErrorExplanation} from "../src/lib/whatsapp-manager-policy";
const now=new Date("2026-12-28T09:00:00Z");
const open={...defaultWhatsAppControl,paused:false,automatic:true,manual:true};
const phone="01000000000";
const normalized="201000000000";
test("manager starts fail-closed; absent and invalid controls deny every send",()=>{
 for(const c of [undefined,null,defaultWhatsAppControl,{...open,monthlyLimitMicros:2000001}])for(const auto of [true,false])assert.equal(controlAllows(c,auto,true),false);
});
test("pause overrides owner, staff and automatic privileges",()=>{
 for(const auto of [true,false])for(const owner of [true,false])assert.equal(controlAllows({...open,paused:true,staffManual:true},auto,owner),false);
});
test("manual staff permission is independent of automatic confirmation",()=>{
 assert.equal(controlAllows(open,true,false),true);
 assert.equal(controlAllows(open,false,false),false);
 assert.equal(controlAllows(open,false,true),true);
 assert.equal(controlAllows({...open,staffManual:true},false,false),true);
 assert.equal(controlAllows({...open,automatic:false},true,true),false);
 assert.equal(validControl({...open,manual:false,staffManual:true}),false);
});
test("owner can only decrease the hard $2 estimated reservation cap",()=>{
 assert.equal(budgetAllows(1996000,4000,2000000),true);
 assert.equal(budgetAllows(2000000,4000,2000000),false);
 assert.equal(budgetAllows(396000,4000,399999),false);
 assert.equal(budgetAllows(0,4000,0),false);
 assert.equal(budgetAllows(0,4000,2000001),false);
 assert.equal(budgetAllows(0,0,2000000),false);
 assert.equal(budgetAllows(0,4000,1.5),false);
});
test("consent must be explicit and bound to the actual normalized Egyptian number",()=>{
 assert.deepEqual(consentFields(false,phone,"customer_booking",now),{});
 assert.deepEqual(consentFields(true,"bad","customer_booking",now),{});
 assert.deepEqual(consentFields(true,phone,"customer_booking",now),{whatsappConsentAt:now,whatsappConsentSource:"customer_booking",whatsappConsentPhone:normalized});
});
test("old consent cannot authorize a new number or be silently backfilled",()=>{
 const b={customerPhone:phone,whatsappConsentAt:now,whatsappConsentSource:"staff_verified",whatsappConsentPhone:normalized};
 assert.equal(boundConsent(b),normalized);
 assert.equal(boundConsent({...b,customerPhone:"01100000000"}),null);
 assert.equal(boundConsent({...b,whatsappConsentPhone:null}),null);
 assert.equal(boundConsent({...b,whatsappConsentAt:null}),null);
 assert.equal(boundConsent({...b,whatsappConsentSource:"test_owner"}),null);
});
const rejected={status:"rejected",metaId:null,errorCode:"130429",retryOf:null,updatedAt:new Date(now.getTime()-retryDelayMs)};
test("only a definite transient failure is eligible for owner-reviewed retry",()=>{
 assert.equal(canReviewRetry(rejected,now),true);
 assert.equal(canReviewRetry({...rejected,status:"failed",metaId:"wamid.synthetic",errorCode:"131016"},now),true);
 for(const status of ["unknown","reserved","accepted","sent","delivered","read"])assert.equal(canReviewRetry({...rejected,status},now),false);
 for(const errorCode of [null,"10","190","131026","132001"])assert.equal(canReviewRetry({...rejected,errorCode},now),false);
 assert.equal(canReviewRetry({...rejected,status:"failed"},now),false);
 assert.equal(canReviewRetry({...rejected,metaId:"wamid.synthetic"},now),false);
});
test("retry cannot be immediate, repeated or stale",()=>{
 assert.equal(canReviewRetry({...rejected,updatedAt:now},now),false);
 assert.equal(canReviewRetry({...rejected,retryOf:"existing"},now),false);
 assert.equal(canReviewRetry({...rejected,updatedAt:new Date(now.getTime()-jobMaxAgeMs)},now),false);
});
test("a lease can be recovered only after timeout and without any ledger",()=>{
 const stale=new Date(now.getTime()-jobLeaseMs);
 assert.equal(canRecoverLease("processing",stale,false,now),true);
 assert.equal(canRecoverLease("processing",stale,true,now),false);
 assert.equal(canRecoverLease("processing",now,false,now),false);
 assert.equal(canRecoverLease("review",stale,false,now),false);
});
test("queue expires after 24 hours; future timestamp is rejected",()=>{
 assert.equal(jobIsFresh(now,now),true);
 assert.equal(jobIsFresh(new Date(now.getTime()-jobMaxAgeMs),now),false);
 assert.equal(jobIsFresh(new Date(now.getTime()+1),now),false);
});
test("booking status prioritizes actual delivery over queue or consent",()=>{
 assert.equal(presentationStatus("delivered","submitted",false,"confirmed"),"delivered");
 assert.equal(presentationStatus(undefined,"queued",true,"confirmed"),"queued");
 assert.equal(presentationStatus(undefined,undefined,false,"confirmed"),"no_consent");
 assert.equal(presentationStatus(undefined,undefined,true,"confirmed"),"not_queued");
 assert.equal(presentationStatus(undefined,undefined,true,"pending"),"not_confirmed");
});
test("provider diagnostic never reflects raw arbitrary provider text",()=>{
 assert.ok(safeErrorExplanation("190/4").includes("رمز الوصول"));
 assert.ok(!safeErrorExplanation("secret customer information").includes("secret customer information"));
});
