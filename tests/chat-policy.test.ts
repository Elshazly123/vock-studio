import assert from "node:assert/strict";
import {test} from "node:test";
import {chatPayload,parseChat,chatEnabled,chatTopic,chatTopics,scopedHistory,chatAllowed,privateText,projectChatToken,requestChat,CHAT_PAYLOAD_BYTES} from "../src/lib/chat-policy";
import {chatRecommendationInput} from "../src/lib/bulbul-intent";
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

const q=(content:string)=>parseChat({locale:"ar",messages:[{role:"user",content}]})!;
test("Bulbul distinguishes package availability, calendar availability and multi-topic questions",()=>{
 assert.deepEqual(chatTopics("customer",q("عايز أصور ريلز، إيه الباقات المتاحة؟")),["reels"]);
 assert.deepEqual(chatTopics("customer",q("أسعار البودكاست والريلز")),["podcast","reels"]);
 assert.deepEqual(chatTopics("customer",q("مواعيد الريلز المتاحة")),["reels","booking"]);
 assert.deepEqual(chatTopics("owner",q("الحجوزات والتحصيل")),["finance","bookings"]);
 assert.equal(chatAllowed({...control,customerTopics:["reels"]},"customer",q("أسعار البودكاست والريلز")),false);
 assert.equal(chatAllowed({...control,managerTopics:["finance"]},"owner",q("الحجوزات والتحصيل")),false);
});
test("regular references to catalog reset previous scope; permission revocation strips stale context",()=>{
 const follow=parseChat({locale:"ar",messages:[{role:"user",content:"التحصيل"},{role:"assistant",content:"cash summary"},{role:"user",content:"الحجوزات"}]})!;
 assert.equal(scopedHistory({...control,managerTopics:["bookings"]},"owner",follow).messages.length,1);
 const reset=parseChat({locale:"ar",messages:[...raw.messages,{role:"assistant",content:"تمام"},{role:"user",content:"كل الخدمات"}]})!;
 assert.deepEqual(chatTopics("customer",reset),["catalog"]);
});
test("Bulbul recommends only an explicit quantity and budget from user messages",()=>{
 assert.deepEqual(chatRecommendationInput(q("عايز ١٠ ريلز معايا ٦٬٠٠٠ جنيه")),{kind:"recommend",locale:"ar",service:"reels",intent:"reels_count",quantity:10,budget:6000});
 assert.deepEqual(chatRecommendationInput(q("عايز ساعتين إيجار لوكيشن معايا 750 جنيه")),{kind:"recommend",locale:"ar",service:"location",intent:"session",quantity:2,budget:750});
 assert.equal(chatRecommendationInput(q("عايز ريلز")),null);
 assert.equal(chatRecommendationInput(q("عايز 10 ريلز وميزانيتي مش محددة"))?.budget,null);
 assert.equal(chatRecommendationInput(q("عايز 10 ريلز وميزانيتي مبلغ معين")),null);
 assert.equal(chatRecommendationInput(q("عايز 10 ريلز وبودكاست")),null);
 assert.equal(chatRecommendationInput(q("عايز 10 ريلز ومواعيد الحجز")),null);
 const follow=parseChat({locale:"ar",messages:[...raw.messages,{role:"assistant",content:"ميزانيتك 5000؟"},{role:"user",content:"عايز 5 ريلز"}]})!;
 assert.equal(chatRecommendationInput(follow)?.budget,null);
 assert.equal(chatRecommendationInput(q("باقة بودكاست 10 ساعات"))?.intent,"hours_package");
});
test("nine alternating turns accepted; fresh data survives oversized history, name and limits remain fixed",()=>{
 const messages=Array.from({length:9},(_,i)=>({role:i%2?"assistant":"user",content:(i%2?"x".repeat(1500):"س".repeat(580))}));
 const parsed=parseChat({locale:"ar",messages})!;
 assert.ok(parsed);
 assert.equal(parseChat({locale:"ar",messages:[...messages,{role:"assistant",content:"ok"},{role:"user",content:"yes"}]}),null);
 const p=chatPayload("customer",parsed,[{label:"Current price",value:"750 EGP"}]);
 assert.ok(p.messages[0].content.includes("Bulbul (بلبل)"));
 assert.ok(p.messages[1].content.includes("750 EGP"));
 assert.ok(Buffer.byteLength(JSON.stringify(p))<=CHAT_PAYLOAD_BYTES);
});

test("owner conversation routes WhatsApp and returning-client analysis to established scoped modules",()=>{
 const q=(content:string)=>parseChat({locale:"ar",messages:[{role:"user",content}]})!;
 assert.equal(chatTopic("owner",q("حالة واتساب إيه؟")),"health");
 assert.ok(chatTopics("owner",q("فرص إعادة الحجز إيه؟")).includes("editing"));
 assert.equal(chatAllowed({...control,managerTopics:["overview","bookings"]},"owner",q("حالة واتساب إيه؟")),false);
});
test("sales brief retains the customer's camera constraint, ignores assistant guesses and accepts corrections",()=>{
 const messages=[{role:"user",content:"عايز أصور ريلز لمنتجاتي بس مش عايز أظهر"},{role:"assistant",content:"ممكن تظهر"},{role:"user",content:"اقترح فكرة"}];
 const brief=()=>chatPayload("customer",parseChat({locale:"ar",messages})!,[]).messages[0].content;
 assert.match(brief(),/Keep the customer off camera/);
 messages[2].content="غيرت رأيي ممكن أظهر";
 assert.doesNotMatch(brief(),/Keep the customer off camera/);
 assert.match(brief(),/On-camera presentation/);
});
import {customerConversation} from "../src/lib/bulbul-personality";
test("faceless reel consultation reaches the model once and has a usable offline answer",async()=>{
 const chat=parseChat({locale:"ar",messages:[{role:"user",content:"عايز أصور ريلز لمنتجاتي بس مش عايز أظهر"}]})!;
 const local=customerConversation(chat,["reels"],[{summary:"",facts:[],actions:[]}]);
 assert.equal(local.deterministic,false);
 assert.match(local.reply,/من غير ما تظهر/);
 let calls=0;
 const answer="صوّر المنتج وهو بيتستخدم بلقطات قريبة من غير ما وشك يظهر.";
 assert.equal(await requestChat("customer",chat,[],"mock",async(_,init)=>{
  calls++;
  assert.match(String(init?.body),/Keep the customer off camera/);
  return Response.json({choices:[{finish_reason:"stop",message:{content:answer}}]});
 }),answer);
 assert.equal(calls,1);
});
