import {customerConversation,dataLimitReply} from "../src/lib/bulbul-personality";
import {salesDialogue} from "../src/lib/bulbul-intent";
import {test} from "node:test";
import assert from "node:assert/strict";
import {parseChat,chatScope,requestChat,chatTopics} from "../src/lib/chat-policy";
import {socialReply} from "../src/lib/bulbul-personality";
import {salesPlan} from "../src/lib/bulbul-mind";
const chat=(...turns:string[])=>parseChat({locale:"ar",messages:turns.map((content,i)=>({role:i%2?"assistant":"user",content}))})!;
for(const [q,re] of [["يا بلبل انت عندك كام سنة؟",/٢٩/],["واتولدت فين؟",/مدينة نصر/],["عيد ميلادك امتى",/يناير/],["بتحب ايه",/القهوة/],["انت بني آدم؟",/الذكاء الاصطناعي/],["سنك كام ومولود فين",/٢٩.*مدينة نصر/],["مكان ولادتك فين",/القاهرة/]] as const){
 test(q,()=>{for(const owner of [true,false]){
 const c=chat(q);
 assert.equal(chatScope(owner?"owner":"customer",c),"social");
 assert.match(socialReply(c,owner)!.reply,re);
 }});
}
test("story follows biography, no collision with studio",()=>{
 assert.match(socialReply(chat("انت منين","مدينة نصر","احكيلي اكتر"))!.reply,/حامل/);
 assert.equal(socialReply(chat("الاستوديو فين")),null);
 assert.match(socialReply({...chat("how old are you"),locale:"en"})!.reply,/fictional.*29/);
});
test("plan updates across objections and ignores assistant guesses",()=>{
 const c=salesPlan(chat("عايز ريلز لزيادة المبيعات","العميل قلقان","ازاي ابدا"));
 assert.equal(c.goal,"orders");assert.equal(c.concern,"");assert.equal(c.advice,true);
 const d=salesPlan(chat("خايف من الريلز","اه","مش عايز مبيعات، عايز انتشار"));
 assert.equal(d.goal,"reach");assert.equal(d.concern,"risk");
 assert.equal(salesPlan(chat("خايف من الريلز","اه","عايز بودكاست")).concern,"");
 assert.equal(salesPlan(chat("خايف من الريلز","اه","بكام تصوير ريلز؟")).advice,false);
});
test("follow-up reaches gateway with objection and goal, but standalone request stays neutral",async()=>{
 const follow="تنصحني أبدأ إزاي؟";
 const input=chat("عايز ريلز تزود الطلبات بس قلقان من النتيجة","تمام",follow);
 assert.equal(chatScope("customer",chat(follow)),"neutral");
 assert.deepEqual(chatTopics("customer",input),["reels"]);
 let system="";
 await requestChat("customer",input,[],"mock",async(_,opts)=>{
  system=JSON.parse(String(opts?.body)).messages[0].content;
  return Response.json({choices:[]});
 });
 assert.match(system,/Stage objection, goal orders, concern risk/);
 assert.equal(socialReply(chat("سنك كام","٢٩","واتولدت فين؟"))!.reply,"اتولدت في مدينة نصر بالقاهرة.");
});
test("Egyptian mobile spelling in a continuous conversation",()=>{
 const turns:string[]=[];
 for(const [msg,pattern] of [["عرفنى عن نفسك",/بلبل.*٢٩/],["بتحب اى",/القهوة/],["عاوز اصور ريلز",/طلبات/],["مش عارف",/مجال/],["مش عارف بردو",/بريل واحد/]] as const){
  turns.push(msg);
  const c=salesDialogue(chat(...turns));
  const social=socialReply(c);
  if(!social)assert.deepEqual(chatTopics("customer",c),["reels"]);
  const r=social??customerConversation(c,["reels"],[]);
  assert.match(r.reply,pattern);
  assert.doesNotMatch(r.reply,/توضح قصدك|كام ريل/);
  turns.push(r.reply);
 }
});
for(const answer of ["مش عارف","مش عارفة","معرفش","لسه مش محدد","مش عارف كام ريل"]){
 test("uncertain about count "+answer,()=>{
 const c=chat("عاوز اصور ريلز","كام ريل في الجلسة؟",answer);
 assert.deepEqual(chatTopics("customer",c),["reels"]);
 assert.match(dataLimitReply(c,false).reply,/مجال/);
 assert.doesNotMatch(dataLimitReply(chat("عاوز اصور ريلز","تمام","موضوع جديد","تمام",answer),false).reply,/مجال/);
 });
}

import {conversationPlan} from "../src/lib/bulbul-mind";
import {scopedHistory} from "../src/lib/chat-policy";
import {customerTopics,managerTopics} from "../src/lib/ai-assistant-policy";
const control={managerEnabled:true,customerEnabled:true,managerTopics,customerTopics,version:1,modelMonthlyLimit:300};
const thread=chat("عاوز اصور ريلز","بتشتغل في إيه؟","عندي شركة تشطيبات","معاك صور؟","عندي صور بس ومش عايز أظهر");
test("model receives the customer's own industry and assets without the catalogue",async()=>{
 const c=scopedHistory(control,"customer",thread,true);
 assert.equal(c.messages.length,5);
 let wire="";
 const answer="ابدأ بصورة الأوضة بعد التشطيب، وارجع لنفس الزاوية قبل الشغل. كده الفرق هيبان من غير ما تظهر.";
 const result=await requestChat("customer",c,[{label:"unused",value:"internal secret"}],"mock",async(_,opts)=>{
  wire=String(opts?.body);return Response.json({choices:[{finish_reason:"stop",message:{content:answer}}]});
 },undefined,true);
 assert.equal(result,answer);
 assert.match(wire,/شركة تشطيبات/);assert.match(wire,/عندي صور/);assert.doesNotMatch(wire,/internal secret/);
});
test("a disabled topic cannot anchor the consultation",()=>{
 const c=scopedHistory({...control,customerTopics:customerTopics.filter(t=>t!=="reels")},"customer",thread,true);
 assert.equal(conversationPlan(c,chatScope("customer",c)),null);
});
for(const msg of ["السعر كام","العربون كام","عندكم مواعيد؟","٥ ريلز","خلاص احجز","اكتب كود","إلغاء","رقم واتساب","بكام تصوير الريلز","إيه الباقات؟","عرفني عن نفسك","سعر الدولار"]){
 test("no freeform handling for "+msg,()=>{
 const c=chat("عاوز اصور ريلز","تمام",msg);
 assert.equal(conversationPlan(c,chatScope("customer",c)),null);
 });
}
test("no fabricated price, actions or repeated questions on uncertainty",async()=>{
 const c=chat("عاوز اصور ريلز","هدفك؟","مش عارف","مجالك؟","مش عارف بردو");
 for(const content of ["سعره ألف جنيه","حجزتلك","تحب تبدأ بإيه؟","صور كام ريل","العرض ١٠ جنيه"]){
 const result=await requestChat("customer",c,[],"mock",async()=>Response.json({choices:[{finish_reason:"stop",message:{content}}]}),undefined,true);
 assert.equal(result,null);
 }
});
test("compact excess questions without inventing a quote",async()=>{
 const c=chat("عاوز اصور ريلز");
 const ask=(content:string)=>requestChat("customer",c,[],"mock",async()=>Response.json({choices:[{finish_reason:"stop",message:{content}}]}),undefined,true);
 assert.equal(await ask("بتشتغل في مجال إيه؟ وعايز كام فيديو؟"),"بتشتغل في مجال إيه؟");
 assert.equal(await ask("بتشتغل في مجال إيه؟ وعايز خصم ١٠ جنيه؟"),null);
 assert.equal(await ask("ورّي النتيجة في ٣ ثواني."),"ورّي النتيجة في ثواني قليلة.");
});
import {consultationFallback,consultationIssue} from "../src/lib/bulbul-mind";
test("uncertainty ends on a concrete answer even if model is unavailable",()=>{
 const first=chat("عاوز اصور ريلز","إيه مجالك؟","مش عارف أصور إيه أصلا");
 const next=chat("عاوز اصور ريلز","إيه مجالك؟","مش عارف أصور إيه أصلا","منتج ولا خدمة؟","عندي شركة تشطيبات");
 const a=conversationPlan(first,"business")!,b=conversationPlan(next,"neutral")!;
 assert.equal(consultationIssue("قوللي مجالك الأول",a),"repeat_qualification");
 assert.equal(b.uncertainty,0);
 assert.match(consultationFallback(next,b,""),/قبل التشطيب/);
});
import {conciseConsultation} from "../src/lib/bulbul-mind";
test("text-only chat never asks for photo uploads and keeps caption format offline",()=>{
 const c=chat("عايز ريلز لشركة تشطيبات","ورّي النتيجة","اكتبلي جملة واحدة بس تتحط على أول صورة من غير أي شرح");
 const plan=conversationPlan(c,"neutral")!;
 assert.match(consultationFallback(c,plan,""),/الحيطة/);
 assert.equal(consultationIssue("ابعت صورة من مشروعك",plan),"unsupported_upload");
 assert.equal(conciseConsultation("ابدأ بأقوى تفصيلة في التشطيب. اقترح تبعت أحسن صورة عندك.",plan),"ابدأ بأقوى تفصيلة في التشطيب.");
});
