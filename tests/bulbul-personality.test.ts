import test from "node:test";
import assert from "node:assert/strict";
import {customerConversation,managerConversation,recommendationReply,socialReply,groundedShortReply,BULBUL_MAX_MODEL_REPLY} from "../src/lib/bulbul-personality";
import {chatPayload,parseChat,requestChat,CHAT_PAYLOAD_BYTES} from "../src/lib/chat-policy";
import {chatRecommendationInput} from "../src/lib/bulbul-intent";
import type {Answer} from "../src/lib/ai-assistant-data";
import type {ManagerReport,ManagerAlert} from "../src/lib/studio-manager-policy";
import type {SalesRecommendation,SalesOption} from "../src/lib/sales-assistant-policy";
const q=(content:string,locale:"ar"|"en"="ar")=>parseChat({locale,messages:[{role:"user",content}]})!;
const answers:Answer[]=[{summary:"Current catalogue",facts:[{label:"ريلز · ساعة واحدة",value:"١٬٨٦٠ جنيه"},{label:"ريلز · ساعتين",value:"٣٬٤٠٠ جنيه"},{label:"ريلز · يشمل حسب الكتالوج",value:"التصوير"},{label:"باقة 10 ريلز",value:"٦٬٩٥٠ جنيه"}],actions:[{label:"الأسعار",href:"/ar/pricing"},{label:"الحجز",href:"/ar/sets",kind:"book"}]}];
test("friendly qualifying conversation leads with one question, not a price dump",()=>{
 const r=customerConversation(q("عايز أصور ريلز"),["reels"],answers);
 assert.match(r.reply,/الهدف/);assert.doesNotMatch(r.reply,/كام ريل/);assert.equal(r.reply.match(/؟/g)?.length,1);assert.doesNotMatch(r.reply,/١٬٨٦٠/);
 assert.equal(r.deterministic,true);assert.equal(r.actions.length,0);
 assert.match(socialReply(q("السلام عليكم"))!.reply,/وعليكم السلام/);
 assert.equal(socialReply(q("شكرا"))!.reply,"تحت أمرك.");
});
test("direct price answer uses only current factual figures and concise CTA",()=>{
 const r=customerConversation(q("سعر الريلز كام؟"),["reels"],answers);
 assert.match(r.reply,/١٬٨٦٠ جنيه/);assert.match(r.reply,/٣٬٤٠٠ جنيه/);
 assert.doesNotMatch(r.reply,/٦٬٩٥٠/);assert.equal(r.deterministic,true);assert.ok(r.reply.length<220);
 assert.equal(r.actions[0].href,"/ar/pricing");
 assert.doesNotMatch(customerConversation(q("بكام؟"),["catalog"],answers).reply,/١٬٨٦٠/);
});
test("price objection asks for budget or offers a quote, not an imagined discount",()=>{
 const r=customerConversation(q("الريلز غالية"),["reels"],answers);
 assert.match(r.reply,/ميزانيتك/);assert.equal(r.actions[0].kind,"quote");assert.doesNotMatch(r.reply,/\d|[٠-٩]/);
});
test("booking response cannot claim an actual slot is available or confirm payment",()=>{
 const r=customerConversation(q("متاح بكرة؟"),["booking"],[{summary:"",actions:answers[0].actions,facts:[]}]);
 assert.match(r.reply,/شاشة الحجز/);assert.match(r.reply,/بعد مراجعة الدفع/);assert.equal(r.actions[0].kind,"book");
});
test("package inclusion questions do not treat category facts as guarantees",()=>{
 const r=customerConversation(q("باقة 10 ريلز تشمل التصوير؟"),["reels"],answers);
 assert.doesNotMatch(r.reply,/يشمل حسب الكتالوج/);assert.match(r.reply,/تتأكد من الفريق/);
});
const opt:SalesOption={id:"x",quantity:5,title:"باقة 5 ريلز",description:"تصوير في جلسة واحدة",price:3000,deposit:null,balance:null,includes:[],action:{kind:"contact",label:"راجع الباقة",href:"/ar/pricing?service=reels",external:false}};
const result:SalesRecommendation={kind:"recommend",mode:"local",service:"reels",intent:"reels_count",status:"matched",summary:"long old summary",options:[opt,{...opt,id:"y",title:"Other option",price:4000}],quote:{label:"عرض مخصص",href:"/ar/pricing#custom",external:false},checkedAt:"2026-12-30T00:00:00Z"};
test("recommends one exact verified match; staff payment, no fake availability",()=>{
 const r=recommendationReply(q("عايز 5 ريلز"),result);
 assert.equal(r.verified.length,1);assert.equal(r.verified[0].label,opt.title);
 assert.match(r.reply,/الدفع مع الفريق/);assert.equal(r.actions[0].kind,"contact");
 assert.doesNotMatch(r.reply,/long old summary/);
 const missed=recommendationReply(q("عايز 5 ريلز"),{...result,status:"over_budget",options:[]});
 assert.equal(missed.verified.length,0);assert.equal(missed.actions[0].kind,"quote");assert.match(missed.reply,/من غير وعد بخصم/);
 const objection=recommendationReply(q("غالي"),result);assert.equal(objection.actions[0].kind,"quote");
});
test("one bare numeric answer may advance service qualification, never taken from assistant's text",()=>{
 const input=parseChat({locale:"ar",messages:[{role:"user",content:"عايز أصور ريلز"},{role:"assistant",content:"كام ريل؟"},{role:"user",content:"٥"}]})!;
 assert.equal(chatRecommendationInput(input)?.intent,"reels_count");assert.equal(chatRecommendationInput(input)?.quantity,5);
 const ambiguous=parseChat({locale:"ar",messages:[{role:"user",content:"سعر الريلز كام؟"},{role:"assistant",content:"الميزانية؟"},{role:"user",content:"5"}]})!;
 assert.equal(chatRecommendationInput(ambiguous),null);
});
const urgent:ManagerAlert={id:"past-balances",module:"finance",severity:"urgent",title:"راجع المتبقي",reason:"جلستان بقيمة 1500 جنيه حسب السجل.",action:"راجع التحصيل",href:"/admin?section=finance"};
const watch:ManagerAlert={id:"quote-expiring",module:"quotations",severity:"watch",title:"عرض ينتهي",reason:"عرض واحد مفتوح.",action:"راجع عروض الأسعار",href:"/admin/quotations"};
const report:ManagerReport={topic:"overview",mode:"local",modelCalls:0,day:"2026-12-30",asOf:"2026-12-30T00:00:00Z",unavailable:["health"],alerts:[watch,urgent],sections:[{module:"finance",href:urgent.href,title:"التحصيل",description:"ليس ربحًا",metrics:[{label:"صافي حركة التحصيل هذا الشهر",value:"5000 جنيه"},{label:"متبقي لجلسات سابقة",value:"1500 جنيه"},{label:"قيمة جلسات الشهر",value:"7000 جنيه"}]}]};
test("leadership prioritizes urgent evidence and next action, flags missing data",()=>{
 const r=managerConversation(q("إيه أهم حاجة أراجعها النهارده؟"),report);
 assert.match(r.reply,/راجع المتبقي/);assert.match(r.reply,/1500 جنيه/);assert.match(r.reply,/الخطوة/);assert.match(r.reply,/مش متاحة/);
 assert.doesNotMatch(r.reply,/عرض ينتهي/);assert.equal(r.actions[0].href,urgent.href);
});
test("direct financial answer distinguishes recorded cash from profit, never guesses",()=>{
 const r=managerConversation(q("الربح كام؟"),{...report,topic:"finance"});
 assert.match(r.reply,/5000 جنيه/);assert.match(r.reply,/مش صافي ربح/);
 assert.equal(managerConversation(q("التحصيل"),{...report,sections:[],alerts:[]}).reply,"البيانات المطلوبة مش متاحة حاليًا. راجع القسم قبل اتخاذ قرار.");
});
test("role-specific bounded prompts and guarded optional model replies",async()=>{
 const p=chatPayload("customer",q("عايز أصور ريلز"),[{label:"price",value:"750 EGP"}]);
 assert.match(p.messages[0].content,/consultative sales closer/);assert.match(p.messages[0].content,/fake scarcity/);
 assert.match(chatPayload("owner",q("التحصيل"),[]).messages[0].content,/highest-priority decision/);
 assert.ok(Buffer.byteLength(JSON.stringify(p))<=CHAT_PAYLOAD_BYTES);
 assert.ok(groundedShortReply("السعر ٧٥٠ جنيه",[{label:"price",value:"750 EGP"}]));
 assert.equal(groundedShortReply("السعر ٧٦٠ جنيه",[{label:"price",value:"750 EGP"}]),false);
 assert.equal(groundedShortReply("x".repeat(BULBUL_MAX_MODEL_REPLY+1),[]),false);
 assert.equal(groundedShortReply("go to https://example.com",[]),false);
 const response=Response.json({choices:[{finish_reason:"stop",message:{content:"السعر 999 جنيه"}}]});
 assert.equal(await requestChat("customer",q("بكام"),[{label:"price",value:"750 EGP"}],"test",async()=>response),null);
});
test("count comparison does not mix reel-count packages with session rates",()=>{
 const withCounts:Answer[]=[{...answers[0],facts:[...answers[0].facts,{label:"باقة · 5 ريلز · الحجز والدفع مع الفريق",value:"٣٬٠٠٠ جنيه"},{label:"باقة · 10 ريلز · الحجز والدفع مع الفريق",value:"٥٬٠٠٠ جنيه"}]}];
 const r=customerConversation(q("5 ريلز ولا 10 ريلز؟"),["reels"],withCounts);
 assert.match(r.reply,/٣٬٠٠٠ جنيه/);assert.match(r.reply,/٥٬٠٠٠ جنيه/);assert.doesNotMatch(r.reply,/١٬٨٦٠|٣٬٤٠٠/);
 assert.equal(r.actions[1].kind,"quote");
});

test("larger duration is not sold as best fit when a customer asks for an exact shorter session",()=>{
 const larger={...opt,quantity:8,title:"لوكيشن 8 ساعات",price:3200,action:{kind:"book" as const,label:"Book",href:"/ar/sets",external:false}};
 const r=recommendationReply(q("عايز ساعتين لوكيشن"),{...result,service:"location",intent:"session",options:[larger]},2);
 assert.match(r.reply,/ساعتين/);assert.doesNotMatch(r.reply,/٨ ساعات|8 ساعات/);
 assert.doesNotMatch(r.reply,/الأنسب|3200/);assert.deepEqual(r.verified,[]);
 assert.equal(r.actions.length,1);assert.equal(r.actions[0].kind,"quote");
});
test("price resistance removes the closing push, explicit close shows only the team step",()=>{
 const resistance=recommendationReply(q("غالي"),result,5,4000);
 assert.deepEqual(resistance.actions.map(a=>a.kind),["quote"]);assert.match(resistance.reply,/العدد/);
 const closing=recommendationReply(q("book it"),result,5,4000);
 assert.deepEqual(closing.actions.map(a=>a.kind),["contact"]);assert.match(closing.reply,/٣٬٠٠٠/);
});
