import test from "node:test";
import assert from "node:assert/strict";
import {allowedTopic,permittedModelCalls,parseControlCommand,type Control} from "../src/lib/ai-foundation-policy";
import {modelPayload,requestModel,type ModelInput} from "../src/lib/ai-model-transport";
const base:Control={managerEnabled:true,customerEnabled:true,managerTopics:["overview","finance"],customerTopics:["catalog","booking"],modelMonthlyLimit:0,version:0};
const enabled={VOCK_AI_MODEL_ENABLED:"1",VERCEL:"1"};
test("manager and customer permissions independent and fail closed",()=>{
 assert.equal(allowedTopic(base,"owner","finance"),true);assert.equal(allowedTopic(base,"customer","finance"),false);assert.equal(allowedTopic(base,"customer","booking"),true);
 assert.equal(allowedTopic({...base,customerEnabled:false},"customer","booking"),false);assert.equal(allowedTopic({...base,managerEnabled:false},"owner","finance"),false);
 assert.equal(allowedTopic({...base,customerTopics:["finance"]},"customer","finance"),false);
});
test("database zero blocks external model even with activation flag and OIDC",()=>{
 assert.equal(permittedModelCalls(base,enabled),0);assert.equal(permittedModelCalls({...base,modelMonthlyLimit:10},{}),0);
 assert.equal(permittedModelCalls({...base,modelMonthlyLimit:30},enabled),30);assert.equal(permittedModelCalls({...base,modelMonthlyLimit:301},enabled),300);
 for(const v of [-1,0.5,NaN,Infinity])assert.equal(permittedModelCalls({...base,modelMonthlyLimit:v},enabled),0);
});
test("strict settings schema refuses forged budget, actor, version and topics",()=>{
 const {modelMonthlyLimit,...control}=base; const valid={action:"settings",...control};
 assert.deepEqual(parseControlCommand(valid),valid);
 for(const command of [{...valid,modelMonthlyLimit:100},{...valid,actorId:"x"},{...valid,version:-1},{...valid,managerTopics:["overview","overview"]},{...valid,customerTopics:["finance"]},{...valid,managerEnabled:"true"},{action:"execute",kind:"booking_review"}])assert.equal(parseControlCommand(command),null);
});
test("review requests accept only allowlisted kinds and decisions",()=>{
 assert.ok(parseControlCommand({action:"request",kind:"booking_review"}));
 assert.equal(parseControlCommand({action:"request",kind:"booking_review",bookingId:"real"}),null);
 assert.equal(parseControlCommand({action:"request",kind:"send_whatsapp"}),null);
 assert.ok(parseControlCommand({action:"decision",id:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",decision:"approved"}));
 assert.equal(parseControlCommand({action:"decision",id:"bad",decision:"approved"}),null);
});
const owner:ModelInput={audience:"owner",topic:"finance",locale:"en",facts:{monthBookings:4,monthBooked:1000,incidents:5,phone:123456789,monthHours:NaN}};
test("provider payload only includes scoped numeric data and no tools or PII",()=>{
 const p=modelPayload(owner);assert.deepEqual(JSON.parse(p.messages[1].content),{topic:"finance",facts:{monthBookings:4,monthBooked:1000}});
 assert.equal(Object.hasOwn(p,"tools"),false);assert.equal(p.max_completion_tokens,450);
 const publicPayload=modelPayload({audience:"customer",topic:"catalog",locale:"ar",facts:owner.facts});
 assert.deepEqual(JSON.parse(publicPayload.messages[1].content),{topic:"catalog",facts:{}});
 assert.throws(()=>modelPayload({...owner,audience:"customer"}));
});
test("mock gateway uses fixed URL and no redirects, no real model requests",async()=>{
 let calls=0;
 const transport:typeof fetch=async(url,init)=>{calls++;assert.equal(url,"https://ai-gateway.vercel.sh/v1/chat/completions");assert.equal(init?.redirect,"error");assert.equal(init?.method,"POST");assert.equal(JSON.parse(String(init?.body)).max_completion_tokens,450);return Response.json({choices:[{message:{content:"  Review records.  "},finish_reason:"stop"}]})};
 assert.deepEqual(await requestModel(owner,"synthetic-only",transport),{mode:"ai",advice:"Review records."});assert.equal(calls,1);
});
test("mock gateway failure, tools, truncation and oversized output fail safely",async()=>{
 for(const data of [{choices:[{message:{content:"bad",tool_calls:[{}]},finish_reason:"stop"}]},{choices:[{message:{content:"partial"},finish_reason:"length"}]},{choices:[{message:{content:"a".repeat(1801)},finish_reason:"stop"}]},{}]){
  assert.deepEqual(await requestModel(owner,"synthetic-only",async()=>Response.json(data)),{mode:"unavailable",advice:null});
 }
 assert.deepEqual(await requestModel(owner,"synthetic-only",async()=>new Response(null,{status:429})),{mode:"unavailable",advice:null});
 assert.deepEqual(await requestModel(owner,"synthetic-only",async()=>{throw Error("offline")}),{mode:"unavailable",advice:null});
});
