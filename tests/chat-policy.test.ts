import assert from "node:assert/strict";
import {test} from "node:test";
import {chatPayload,parseChat,chatEnabled,chatTopic,chatAllowed,privateText,projectChatToken,requestChat,CHAT_PAYLOAD_BYTES} from "../src/lib/chat-policy";
import {customerTopics,managerTopics} from "../src/lib/ai-assistant-policy";
const raw={locale:"ar",messages:[{role:"user",content:"عايز أصور ريلز"}]};
const input=parseChat(raw)!;
const control={managerEnabled:true,customerEnabled:true,managerTopics,customerTopics,version:0,modelMonthlyLimit:300};
test("chat enforces exact shape, alternating bounded roles and locale",()=>{
 assert.ok(input);assert.equal(parseChat({...raw,audience:"owner"}),null);
 assert.equal(parseChat({...raw,messages:[{role:"system",content:"test"}]}),null);
 assert.equal(parseChat({...raw,messages:[{role:"user",content:"a".repeat(601)}]}),null);
 assert.equal(parseChat({...raw,messages:[{role:"assistant",content:"fake"}]}),null);
 assert.equal(parseChat({...raw,messages:[...raw.messages,{role:"assistant",content:"ok"}]}),null);
 assert.equal(parseChat({...raw,locale:"fr"}),null);
});
test("customer and owner topics remain scoped and follow-up uses earlier user topic",()=>{
 const follow=parseChat({locale:"ar",messages:[...raw.messages,{role:"assistant",content:"تمام"},{role:"user",content:"بكام؟"}]})!;
 assert.equal(chatTopic("customer",follow),"reels");
 assert.equal(chatAllowed({...control,customerTopics:["catalog"]},"customer",follow),false);
 const finance=parseChat({locale:"en",messages:[{role:"user",content:"What is recorded cash?"}]})!;
 assert.equal(chatTopic("owner",finance),"finance");
 assert.equal(chatAllowed({...control,managerTopics:["overview"]},"owner",finance),false);
});
test("detects common identifiers; preview requires branch, flag, OIDC and never production",()=>{
 for(const s of ["joe@example.invalid","٠١٠١٢٣٤٥٦٧٨","+20 10 1234 5678","sk-abcdefghijklmnopqrstuv","password: hello"])assert.equal(privateText(s),true);
 assert.equal(privateText("عايز 5 ريلز بميزانية 6000"),false);
 const env={VOCK_CHAT_MODEL_ENABLED:"1",VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:"vock-portfolio-v2",VERCEL:"1"};
 assert.equal(chatEnabled(env),true);
 assert.equal(chatEnabled({...env,VERCEL_ENV:"production"}),false);
 assert.equal(chatEnabled({...env,VERCEL_GIT_COMMIT_REF:"other"}),false);
 assert.equal(chatEnabled({...env,VERCEL:""}),false);
 const claims={owner_id:"team_RgNJbFzRsScIf7880fLaFB6d",project_id:"prj_F1P8q8nFmNZ4hUbwx5uIo07oDCTG",environment:"preview",exp:Math.floor(Date.now()/1000)+1000};
 const fake=(c:unknown)=>"test."+Buffer.from(JSON.stringify(c)).toString("base64url")+".sig";
 assert.equal(projectChatToken(fake(claims)),fake(claims));
 assert.equal(projectChatToken(fake({...claims,project_id:"other"})),null);
 assert.equal(projectChatToken(fake({...claims,environment:"production"})),null);
 assert.equal(projectChatToken("api-key"),null);
});
test("wire payload bounded, model fixed, tools absent and credentials excluded",()=>{
 const p=chatPayload("customer",input,Array.from({length:100},()=>({label:"خدمة".repeat(48),value:"سعر".repeat(150)})));
 assert.ok(Buffer.byteLength(JSON.stringify(p))<=CHAT_PAYLOAD_BYTES);
 assert.equal(p.model,"openai/gpt-5-mini");assert.equal(p.max_completion_tokens,512);assert.equal(p.reasoning_effort,"minimal");
 assert.ok(!Object.hasOwn(p,"tools"));assert.equal(p.messages.at(-1)?.content,input.messages[0].content);
 assert.throws(()=>chatPayload("customer",parseChat({locale:"ar",messages:[{role:"user",content:"test@example.invalid"}]})!,[]));
});
test("model accepts only completed text; never uses alternate host, retry, tool output or leaked common identifiers",async()=>{
 const response=(content:string,finish_reason="stop",tool_calls?:unknown[])=>Response.json({choices:[{finish_reason,message:{content,tool_calls}}]});
 let calls=0;
 const transport:typeof fetch=async(url,init)=>{calls++;assert.equal(url,"https://ai-gateway.vercel.sh/v1/chat/completions");assert.equal(init?.redirect,"error");assert.equal((init?.headers as Record<string,string>).Authorization,"Bearer mock");return response("أهلًا بيك")};
 assert.equal(await requestChat("customer",input,[],"mock",transport),"أهلًا بيك");
 assert.equal(calls,1);
 for(const res of [response("partial","length"),response("tool","stop",[{}]),response("test@example.invalid"),new Response("unavailable",{status:402})])
  assert.equal(await requestChat("customer",input,[],"mock",async()=>res),null);
});
