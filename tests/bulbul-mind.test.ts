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
