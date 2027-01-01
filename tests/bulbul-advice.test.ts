import {depositRequest,chatRecommendationInput} from "../src/lib/bulbul-intent";
import {turnQuantity,salesRequirements} from "../src/lib/bulbul-sales-context";
import {test} from "node:test";
import assert from "node:assert/strict";
import {sceneAdvice,weakCreativeReply} from "../src/lib/bulbul-advice";
import {customerConversation,dataLimitReply} from "../src/lib/bulbul-personality";
import {dialogueBrief,parseChat,requestChat,chatTopics} from "../src/lib/chat-policy";
const example="اقترح فكرة ريلز لبيع ورد من غير ما أظهر";
const input=parseChat({locale:"ar",messages:[{role:"user",content:example}]})!;
test("flower request reaches a scoped consultation with an order goal",()=>{
 assert.match(dialogueBrief("customer",input),/goal signal: orders/);
 assert.ok(chatTopics("customer",input).includes("reels"));
 const local=customerConversation(input,["reels"],[]);
 assert.equal(local.deterministic,false);
 assert.match(local.reply,/البوكيه.*ابعتلنا/);
});
test("reject unusable output and retain original good model copy",async()=>{
 const run=(content:string)=>requestChat("customer",input,[],"mock",async()=>Response.json({choices:[{finish_reason:"stop",message:{content}}]}));
 assert.equal(await run("افتتاحية صوتية: هدية بتتكلم. خاتمة صوتية: ابعت مشاعر."),null);
 const ok="صوّر الورد قبل وبعد التغليف. ابعتلنا لونك المفضل ونرشّحلك بوكيه.";
 assert.equal(await run(ok),ok);
});
for(const [subject,detail] of [["برجر","الحشو"],["ساعات يد","المعصم"],["كوتشي","النعل"],["تيشيرت","جينز"],["جرابات","الجراب"]]){
 test(subject,()=>{
 const query="فكرة ريل لبيع "+subject;
 assert.ok(sceneAdvice(query)?.includes(detail));
 assert.ok(!sceneAdvice(query+" من غير بيع")?.includes("ابعت"));
 assert.ok(weakCreativeReply(query+" هوك بس","اطلب دلوقتي"));
 assert.doesNotMatch(sceneAdvice(query+" هوك فقط")!,/ابعت|صور/);
 });
}
test("preserve custom constraints and commercial questions",()=>{
 for(const suffix of ["بكام","واتساب","وبرجر","بالإنجليزي","مع خصم","بميزانية محددة","سكريبت"])assert.equal(sceneAdvice(example+" "+suffix),null);
});
for(const duration of ["ساعتين ونص","٢ ساعة وربع","1.5 hours","٢٫٥ ساعة","two hours and a half","ساعة إلا ربع"]){
 test("no rounded or stale quote for "+duration,()=>{
  assert.equal(turnQuantity(duration,"reels"),null);
  const history=["عايز ريلز ساعتين",duration];
  assert.equal(salesRequirements(history,"reels").quantity,null);
  assert.equal(salesRequirements([...history,"٤ ساعات"],"reels").quantity,4);
 });
}
test("do not publish unverified product longevity or conversion promises",async()=>{
 for(const content of ["صوّر الورد عشان تبرز الطراوة والريحة اللي بتدوم يومين. ابعتلنا العدد.","صوّر البوكيه. مبيعات مضمونة، ابعتلنا.","Show a flower that stays fresh for two days."]){
  const reasons:string[]=[];
  assert.equal(await requestChat("customer",input,[],"mock",async()=>Response.json({choices:[{finish_reason:"stop",message:{content}}]}),reason=>reasons.push(reason)),null);
  assert.deepEqual(reasons,["creative_claim"]);
 }
});
test("risk concerns before qualification",()=>{
 for(const content of ["عايز أصور ريلز لمطعم بس خايف أدفع ومحدش يطلب، أبدأ بإيه؟","قلقان من نتيجة الريلز على المبيعات"]){
  const user=parseChat({locale:"ar",messages:[{role:"user",content}]})!;
  const result=customerConversation(user,["reels"],[]);
  assert.match(result.reply,/مفيش ضمان.*ريل واحد.*اتحولت لطلب/);
  assert.doesNotMatch(result.reply,/كام ريل/);
 }
});
test("no customer photo requests",async()=>{
 const content="صوّر الساعة. عجبك موديل؟ ابعتلنا صورة المعصم ونساعدك تختار.";
 assert.equal(await requestChat("customer",input,[],"mock",async()=>Response.json({choices:[{finish_reason:"stop",message:{content}}]})),null);
});
test("limited consultation uses no model, pricing links or manager data",()=>{
 const chat=parseChat({locale:"ar",messages:[{role:"user",content:"عندي محل ساعات يد، اقترح فكرة ريلز تزود الطلبات"}]})!;
 const result=dataLimitReply(chat,false);
 assert.match(result.reply,/سوارين.*ابعتلنا/);
 assert.equal(result.deterministic,true);
 assert.deepEqual(result.actions,[]);
 assert.doesNotMatch(dataLimitReply(chat,true).reply,/سوارين/);
 assert.doesNotMatch(dataLimitReply(parseChat({locale:"ar",messages:[{role:"user",content:"بكام تصوير فكرة ريلز ساعات يد"}]})!,false).reply,/سوارين/);
});
for(const [correction,quantity] of [["طيب لو ساعة واحدة بكام؟",1],["طب خليها ٤ ساعات",4]] as const){
 test("preserve location through price correction and deposit "+correction,()=>{
 const turns=["بكام لوكيشن ساعتين ونص؟","اطلب عرض سعر",correction,"السعر حسب المدة","العربون كام؟"];
 const chat=(n:number)=>parseChat({locale:"ar",messages:turns.slice(0,n).map((content,i)=>({role:i%2?"assistant":"user",content}))})!;
 assert.equal(chatRecommendationInput(chat(1)),null);
 assert.equal(chatRecommendationInput(chat(3))?.quantity,quantity);
 assert.equal(depositRequest(chat(5))?.service,"location");
 assert.equal(depositRequest(chat(5))?.quantity,quantity);
 });
}
