import test from "node:test";
import assert from "node:assert/strict";
import {workModules,canWork,workTransition,canVerifyCompletion,dateWithin,parseOperationCommand,scheduleConfigured,scheduleSlot,SLOT_MS,SOURCE_MAX_AGE_MS} from "../src/lib/bulbul-operations-policy";
const owner={id:"owner",isOwner:true,canBookings:true,canQuotations:true},staff={id:"staff",isOwner:false,canBookings:true,canQuotations:false};
test("employees never inherit owner-only finance, health, conversion or quotation scopes",()=>{
 assert.deepEqual(workModules(staff),["bookings","editing"]);
 assert.deepEqual(workModules({...staff,canBookings:false,canQuotations:true}),["quotations"]);
 assert.deepEqual(workModules({...staff,canBookings:false}),[]);
 assert.ok(canWork(owner,["finance"],"finance"));
 assert.ok(!canWork(staff,["finance"],"finance")&&!canWork(staff,["quotations"],"quotations")&&!canWork(staff,["bookings"],"editing"));
});
test("assignment lifecycle requires assignee start and submit, owner decision and verified source",()=>{
 assert.deepEqual(workTransition("assigned","start",false,true,false),{status:"in_progress",event:"started"});
 assert.equal(workTransition("assigned","start",true,false,false),null);
 assert.equal(workTransition("assigned","submit",false,true,false),null);
 assert.deepEqual(workTransition("in_progress","submit",false,true,false),{status:"submitted",event:"submitted"});
 assert.equal(workTransition("submitted","complete",false,true,true),null);
 assert.equal(workTransition("submitted","complete",true,false,false),null);
 assert.deepEqual(workTransition("submitted","complete",true,false,true),{status:"completed",event:"completed"});
 assert.deepEqual(workTransition("submitted","return",true,false,false),{status:"in_progress",event:"returned"});
 assert.equal(workTransition("completed","cancel",true,false,true),null);
 assert.deepEqual(workTransition("assigned","cancel",true,false,false),{status:"cancelled",event:"cancelled"});
});
test("completion refuses outdated, missing, pre-submission and reappeared source reads",()=>{
 const now=new Date(2026,11,30,12),submittedAt=new Date(now.getTime()-30000),cleared={status:"cleared",occurrences:1},work={occurrence:1,submittedAt};
 assert.ok(canVerifyCompletion(cleared,work,now,now));
 for(const task of [null,{...cleared,status:"open"},{...cleared,occurrences:2}])assert.ok(!canVerifyCompletion(task,work,now,now));
 for(const read of [null,new Date(submittedAt.getTime()-1),new Date(now.getTime()+1)])assert.ok(!canVerifyCompletion(cleared,work,read,now));
 assert.ok(!canVerifyCompletion(cleared,{...work,submittedAt:new Date(now.getTime()-SOURCE_MAX_AGE_MS-100)},new Date(now.getTime()-SOURCE_MAX_AGE_MS-1),now));
});
test("due dates are genuine calendar days and bounded",()=>{
 assert.ok(dateWithin("2026-12-30","2026-12-30")&&dateWithin("2027-01-01","2026-12-30"));
 for(const d of ["2026-12-29","2027-02-30","2028-01-01","unknown"])assert.ok(!dateWithin(d,"2026-12-30"));
});
test("commands accept fixed internal assignment actions only",()=>{
 const assign={action:"assign",taskKey:"editing-late",occurrence:1,taskVersion:0,replaceVersion:null,assigneeId:"staff",dueDay:"2026-12-30"};
 assert.deepEqual(parseOperationCommand(assign),assign);
 for(const bad of [{...assign,occurrence:0},{...assign,taskVersion:-1},{...assign,replaceVersion:"0"},{...assign,assigneeId:"../staff"},{...assign,price:25},{action:"sendWhatsApp"},{action:"approve-payment"},{action:"complete",id:"test",version:0,force:true}])assert.equal(parseOperationCommand(bad),null);
 assert.deepEqual(parseOperationCommand({action:"toggle",enabled:false,version:0}),{action:"toggle",enabled:false,version:0});
});
test("scheduler fail-closes on missing secret or wrong branch and reserves one two-hour bucket",()=>{
 const env={VERCEL:"1",VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:"vock-portfolio-v2",VOCK_BULBUL_BACKGROUND_ENABLED:"1",CRON_SECRET:"x".repeat(64)};
 assert.ok(scheduleConfigured(env));
 assert.ok(!scheduleConfigured({...env,CRON_SECRET:"short"})&&!scheduleConfigured({...env,VOCK_BULBUL_BACKGROUND_ENABLED:"0"})&&!scheduleConfigured({...env,VERCEL_GIT_COMMIT_REF:"other"}));
 assert.ok(!scheduleConfigured({...env,VERCEL_ENV:"production"}));
 const now=new Date(SLOT_MS*245000+1000);assert.equal(scheduleSlot(now),245000);assert.equal(scheduleSlot(new Date(now.getTime()+SLOT_MS-1001)),245000);assert.equal(scheduleSlot(new Date(now.getTime()+SLOT_MS)),245001)
});
