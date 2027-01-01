import {test} from "node:test";
import assert from "node:assert/strict";
import {parseChat,chatScope} from "../src/lib/chat-policy";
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
