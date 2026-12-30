import assert from "node:assert/strict";
import {test} from "node:test";
import {socialIntent,followsPriorScope,asksForAnalysis} from "../src/lib/bulbul-conversation";
import {parseChat,chatTopics,chatPayload,requestChat,scopedHistory,chatAllowed,chatNeedsCustomerData, type ChatInput} from "../src/lib/chat-policy";
import {socialReply,customerConversation,managerConversation} from "../src/lib/bulbul-personality";
import {chatRecommendationInput} from "../src/lib/bulbul-intent";
import {customerTopics,managerTopics} from "../src/lib/ai-assistant-policy";
import type {Answer} from "../src/lib/ai-assistant-data";
import type {ManagerReport} from "../src/lib/studio-manager-policy";
const q=(...texts:string[]):ChatInput=>parseChat({locale:"ar",messages:texts.map((content,i)=>({content,role:i%2?"assistant":"user"}))})!;
const control={managerEnabled:true,customerEnabled:true,managerTopics,customerTopics,version:0,modelMonthlyLimit:300};
const catalog:Answer={summary:"Current catalogue",facts:[{label:"ريلز · ساعة",value:"١٨٦٠ جنيه"},{label:"ريلز · يشمل حسب الكتالوج",value:"التصوير"}],actions:[{label:"الأسعار",href:"/ar/pricing"}]};
test("screenshotted conversation is handled socially, without selling or reading a previous sale",()=>{
 const first=q("مساء الفل يا بلبل");
 assert.equal(socialIntent(first.messages[0].content),"evening");
 const greeting=socialReply(first)!;assert.match(greeting.reply,/مساء الفل/);assert.deepEqual(greeting.actions,[]);assert.doesNotMatch(greeting.reply,/حجز|باقة|سعر/);
 const second=q("مساء الفل يا بلبل",greeting.reply,"انت عامل اى الاول");
 const well=socialReply(second)!;assert.match(well.reply,/إنت عامل إيه/);assert.deepEqual(well.actions,[]);assert.equal(well.deterministic,true);assert.doesNotMatch(well.reply,/حجز|ريلز|باقة|لوكيشن/);
 const afterSale=q("عايز 5 ريلز","دي الباقة المطابقة","طيب انت عامل ايه الاول؟");
 assert.equal(chatRecommendationInput(afterSale),null);assert.deepEqual(chatTopics("customer",afterSale),["catalog"]);assert.equal(socialReply(afterSale)?.deterministic,true);
});
test("Arabic variants, combined greeting, identity, acknowledgement, hesitation, repair and reset",()=>{
 for(const greeting of ["مساء الورد يا بلبل","صباح الفل يا بلبل","إنت عامل إيه الأول؟","وانت عامل ايه الاول","اخبارك اى","مساء الفل يا بلبل عامل ايه","انت مين؟","شكرا يا بلبل","الحمد لله","تمام","لسه بفكر","مش عايز احجز دلوقتي","مش ده قصدي","نغير الموضوع"]){
  const r=socialReply(q(greeting));assert.ok(r,greeting);assert.deepEqual(r.actions,[],greeting);assert.equal(r.deterministic,true);
 }
 assert.equal(socialReply(q("مساء الفل يا بلبل، أسعار الريلز كام؟")),null);
 assert.deepEqual(chatTopics("customer",q("مساء الفل يا بلبل، أسعار الريلز كام؟")),["reels"]);
});
test("scope follows only a relevant follow-up; topic switch and reset cannot revive old quantity or private facts",()=>{
 assert.equal(followsPriorScope("طب بكام؟"),true);assert.equal(followsPriorScope("انت عامل اى الاول"),false);
 assert.equal(followsPriorScope("٥"),true);assert.equal(followsPriorScope("عايز أفكار محتوى"),false);
 const after=q("عايز 5 ريلز","اختيار مطابق","طيب بكام؟");assert.equal(chatRecommendationInput(after)?.quantity,5);
 const switched=q("عايز 5 ريلز","اختيار مطابق","عايز أفكار محتوى مختلفة");assert.equal(chatRecommendationInput(switched),null);assert.deepEqual(chatTopics("customer",switched),["catalog"]);
 const reset=q("عايز 5 ريلز","اختيار مطابق","نغير الموضوع","تمام","بكام؟");assert.equal(chatRecommendationInput(reset),null);assert.deepEqual(chatTopics("customer",reset),["catalog"]);
 const owner=q("التحصيل","private aggregate","انت عامل ايه الاول");assert.deepEqual(chatTopics("owner",owner),["overview"]);
 assert.equal(chatAllowed({...control,managerTopics:["bookings"]},"owner",q("التحصيل")),false);
 assert.equal(scopedHistory({...control,managerTopics:["bookings"]},"owner",q("التحصيل","cash","الحجوزات")).messages.length,1);
});
test("consulting is allowed to synthesize relevant facts instead of requiring a booking question",()=>{
 const input=q("أنا بعمل محتوى لبراند، تنصحني أبدأ بإيه؟");
 assert.equal(asksForAnalysis(input.messages[0].content),true);
 const r=customerConversation(input,["catalog"],[catalog]);assert.equal(r.deterministic,false);assert.deepEqual(r.actions,[]);assert.match(r.reply,/فايدة المنتج/);assert.match(r.reply,/المبيعات ولا الانتشار|للمبيعات ولا الانتشار/);
 const p=chatPayload("customer",input,catalog.facts);assert.equal(p.reasoning_effort,"low");assert.equal(p.max_completion_tokens,1024);assert.match(p.messages[0].content,/Conversation first, sales second/);assert.match(p.messages[0].content,/recommendation is optional/);
 const compare=customerConversation(q("إيه الفرق بين ريلز وبودكاست؟"),["reels","podcast"],[catalog,catalog]);assert.equal(compare.deterministic,false);assert.match(compare.reply,/القصير/);
});
test("manager analysis gives multiple scoped indicators, warns about unsupported causality, retains priority",()=>{
 const report:ManagerReport={topic:"finance",day:"2026-12-30",asOf:"2026-12-30",mode:"local",modelCalls:0,sections:[
  {module:"finance",title:"التحصيل",description:"ليس ربحًا",href:"/admin?section=finance",metrics:[{label:"صافي حركة التحصيل هذا الشهر",value:"5000 جنيه"}]},
  {module:"bookings",title:"الحجوزات",description:"المؤكدة",href:"/admin?section=bookings",metrics:[{label:"مؤكد اليوم",value:"3"}]}
 ],unavailable:["health"],alerts:[{id:"pending",module:"bookings",title:"طلبات",reason:"طلب معلق",action:"راجع الطلبات",severity:"today",href:"/admin?section=bookings"}]};
 const answer=managerConversation(q("حلل التحصيل والحجوزات وقول ليه قلوا"),report);
 assert.match(answer.reply,/5000 جنيه/);assert.match(answer.reply,/مؤكد اليوم: 3/);assert.match(answer.reply,/مش كفاية لتحديد السبب/);assert.match(answer.reply,/راجع الطلبات/);assert.match(answer.reply,/مش متاحة/);assert.equal(answer.deterministic,false);
});
test("numeric grounding checks only facts actually present in the bounded model input",async()=>{
 const input=q("حلل الأداء");
 const facts=Array.from({length:100},(_,i)=>({label:"x".repeat(189),value:"z".repeat(480)+(i===99?"999937":"")}));
 const p=chatPayload("owner",input,facts);
 assert.ok(!p.messages[1].content.includes("999937"));
 const fake:typeof fetch=async()=>Response.json({choices:[{finish_reason:"stop",message:{content:"999937"}}]});
 assert.equal(await requestChat("owner",input,facts,"test",fake),null);
});

test("neutral uncertain turns do not fetch catalogues and reject a model sales pitch",async()=>{
 const input=q("ممكن اتكلم معاك شوية؟");assert.equal(chatNeedsCustomerData(input),false);
 assert.equal(chatNeedsCustomerData(q("عايز اعرف سعر الريلز")),true);
 const fallback=customerConversation(input,[],[]);assert.equal(fallback.deterministic,false);assert.deepEqual(fallback.actions,[]);
 const pitch:typeof fetch=async()=>Response.json({choices:[{finish_reason:"stop",message:{content:"تحب تحجز لوكيشن؟"}}]});
 assert.equal(await requestChat("customer",input,[],"mock",pitch),null);
 const normal:typeof fetch=async()=>Response.json({choices:[{finish_reason:"stop",message:{content:"أكيد، قولّي."}}]});
 assert.equal(await requestChat("customer",input,[],"mock",normal),"أكيد، قولّي.");
});

test("consultative fallback uses the stated sales goal and product type, with no repeat question",()=>{
 const input=q("أنا عندي براند ملابس جديد وعايز أعمل محتوى يزود المبيعات، تنصحني أبدأ بإيه؟");
 const answer=customerConversation(input,["catalog"],[catalog]);
 assert.match(answer.reply,/هدفك زيادة المبيعات/);
 assert.match(answer.reply,/الخامة واللبس/);
 assert.match(answer.reply,/الطلبات والاستفسارات المؤهلة/);
 assert.doesNotMatch(answer.reply,/إيه النتيجة|هل الأولوية|حجز|باقة/);
 assert.deepEqual(answer.actions,[]);
});
test("realistic numbered advice passes grounding but invented studio prices do not; failure reason is redacted",async()=>{
 const input=q("أنا عندي براند ملابس وعايز أزود المبيعات، تنصحني بإيه؟");
 const transport=(content:string):typeof fetch=>async()=>Response.json({choices:[{finish_reason:"stop",message:{content}}]});
 const advice="1. صوّر استخدام المنتج.\n2. قِس الطلبات الناتجة.";
 assert.equal(await requestChat("customer",input,[],"test",transport(advice)),advice);
 const diagnostics:string[]=[];
 assert.equal(await requestChat("customer",input,[],"test",transport("1. سعر باقة الريلز ٩٩٩ جنيه."),reason=>diagnostics.push(reason)),null);
 assert.deepEqual(diagnostics,["grounding_or_length"]);
});

test("analysis completion has room for reasoning without raising the monthly request quota",()=>{
 const analysis=chatPayload("customer",q("حلل خطة المحتوى"),[]);
 const ordinary=chatPayload("customer",q("قول لي أهلا"),[]);
 assert.equal(analysis.max_completion_tokens,1024);
 assert.equal(ordinary.max_completion_tokens,512);
 assert.equal(analysis.reasoning_effort,"low");
 assert.equal(ordinary.reasoning_effort,"minimal");
});
