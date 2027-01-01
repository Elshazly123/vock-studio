import assert from "node:assert/strict";
import {test} from "node:test";
import {parseChat,chatScope,chatTopics,chatAllowed,recoverMisunderstoodQuestion,type ChatInput} from "../src/lib/chat-policy";
import {catalogueIntent,isMisunderstanding,repairFollowup} from "../src/lib/bulbul-conversation";
import {chatRecommendationInput,chatSalesRequirements,priorCatalogueBudget} from "../src/lib/bulbul-intent";
import {catalogueDialogue,type CatalogueChoice} from "../src/lib/bulbul-catalogue-dialogue";
import {socialReply} from "../src/lib/bulbul-personality";
import {customerTopic,customerTopics,managerTopics} from "../src/lib/ai-assistant-policy";
const q=(...text:string[]):ChatInput=>parseChat({locale:"ar",messages:text.map((content,i)=>({role:i%2?"assistant":"user",content}))})!;
const choices:CatalogueChoice[]=[
 {id:"loc1",service:"location",intent:"session",quantity:1,title:"لوكيشن · ساعة",price:400,original:500},
 {id:"loc2",service:"location",intent:"session",quantity:2,title:"لوكيشن · ساعتين",price:750,original:750},
 {id:"loc4",service:"location",intent:"session",quantity:4,title:"لوكيشن · 4 ساعات",price:1450,original:1600},
 {id:"rc5",service:"reels",intent:"reels_count",quantity:5,title:"ريلز · باقة 5 ريلز",price:3000,original:null},
 {id:"rc10",service:"reels",intent:"reels_count",quantity:10,title:"ريلز · باقة 10 ريلز",price:5000,original:null},
 {id:"rh1",service:"reels",intent:"session",quantity:1,title:"ريلز · ساعة",price:1860,original:1860},
];
const ctl={managerEnabled:true,customerEnabled:true,managerTopics,customerTopics,version:0,modelMonthlyLimit:0};
test("reported screenshot: alternatives, current offers, correction and context are understood in one dialogue",()=>{
 const base=q("عايز ساعتين لوكيشن ومعايا الف جنيه","ساعتين بـ750 جنيه","طيب اى البدائل");
 assert.equal(catalogueIntent(base.messages.at(-1)!.content),"alternatives");
 assert.equal(chatScope("customer",base),"business");
 assert.deepEqual(chatTopics("customer",base),["location"]);
 assert.equal(chatRecommendationInput(base),null);
 const alt=catalogueDialogue("ar","alternatives","location",choices,chatSalesRequirements(base,"location"));
 assert.match(alt.reply,/٤٠٠ جنيه/);assert.match(alt.reply,/داخل ميزانيتك/);assert.match(alt.reply,/تغيير في المدة/);assert.doesNotMatch(alt.reply,/١٬٤٥٠|٣٬٠٠٠|٧٥٠ جنيه/);
 const offer=q(...base.messages.map(m=>m.content),alt.reply,"اى العروض المتاحة حاليا");
 assert.deepEqual(chatTopics("customer",offer),["catalog"]);assert.equal(customerTopic("اى العروض المتاحة حاليا"),"catalog");
 const result=catalogueDialogue("ar","offers","catalog",choices);
 assert.match(result.reply,/بدل/);assert.match(result.reply,/١٬٤٥٠ جنيه بدل ١٬٦٠٠ جنيه/);assert.doesNotMatch(result.reply,/اختار السيت والميعاد/);
 const broken=q(...offer.messages.map(m=>m.content),"اختار السيت والميعاد","لا انت مش فاهمنى");
 assert.equal(isMisunderstanding(broken.messages.at(-1)!.content),true);
 const recovered=recoverMisunderstoodQuestion("customer",broken);assert.deepEqual(recovered,offer);
 assert.deepEqual(chatTopics("customer",recovered!),["catalog"]);
 assert.equal(chatAllowed({...ctl,customerTopics:["booking"]},"customer",recovered!),false);
});
test("spoken Egyptian and English requests distinguish offers and schedule questions",()=>{
 for(const s of ["اى العروض المتاحة حاليا","ايه عروض النهارده","فيه اوفر؟","what offers are available?","ايه الخصومات","ايه الباقات المتاحه"]){
  assert.ok(catalogueIntent(s),s);assert.deepEqual(chatTopics("customer",q(s)),["catalog"],s);
 }
 assert.deepEqual(chatTopics("customer",q("عروض الريلز المتاحة")),["reels"]);
 assert.deepEqual(chatTopics("customer",q("مواعيد الريلز المتاحة")),["reels","booking"]);
 assert.deepEqual(chatTopics("customer",q("متاح بكرة؟")),["booking"]);
 assert.equal(catalogueIntent("عايز عرض سعر مخصص"),null);
 assert.deepEqual(chatTopics("customer",q("عايز 5 ريلز","رد","فيه خصم؟")),["reels"]);
});
test("no false discount: regular current prices and contact packages are distinct",()=>{
 const r=catalogueDialogue("ar","offers","reels",choices);
 assert.match(r.reply,/مفيش خصم مؤكد/);
 assert.match(r.reply,/٣٬٠٠٠ جنيه/);assert.match(r.reply,/مع الفريق/);
 assert.doesNotMatch(r.reply,/بدل|٤٠٠ جنيه|مواعيد/);
 assert.ok(r.actions.every(a=>!a.external));
 const empty=catalogueDialogue("ar","offers","podcast",choices);
 assert.match(empty.reply,/مش لاقي أسعار مسجلة/);
 assert.doesNotMatch(empty.reply,/[٠-٩]/);
});
test("alternatives never mix reel counts with hours, or go over budget; prior assistant text is not a fact",()=>{
 const input=q("عايز 10 ريلز ومعايا 4000 جنيه","10 ريلز بـ1000 جنيه","في بديل ارخص؟");
 const r=catalogueDialogue("ar","alternatives","reels",choices,chatSalesRequirements(input,"reels"));
 assert.match(r.reply,/٣٬٠٠٠ جنيه/);assert.match(r.reply,/عدد الريلز/);
 assert.doesNotMatch(r.reply,/١٬٨٦٠|٥٬٠٠٠|١٬٠٠٠ جنيه/);
 const narrow=q("عايز 10 ريلز ومعايا 1000 جنيه","رد","اي البدائل");
 assert.match(catalogueDialogue("ar","alternatives","reels",choices,chatSalesRequirements(narrow,"reels")).reply,/مفيش بديل/);
});
test("recovery cannot replay a booking or unrelated personal request, and repeated correction doesn't loop",()=>{
 for(const input of [q("عايز احجز","رد","لا انت مش فاهمني"),q("عايز رسالة اعتذار لخطيبتي","رد","لا انت مش فاهمني"),q("العروض الحالية","رد","لا انت مش فاهمني","حقك عليّ","لا انت مش فاهمني")]){
  assert.equal(recoverMisunderstoodQuestion("customer",input),null);
  assert.match(socialReply(input)!.reply,/حقك علي/);
 }
 const manager=q("حلل التحصيل","رد","انت مش فاهمني");
 assert.deepEqual(chatTopics("owner",recoverMisunderstoodQuestion("owner",manager)!),["finance"]);
});

test("a discount question about an exact package cannot substitute another unit or price",()=>{
 const input=q("عايز 5 ريلز","رد","فيه خصم؟");
 const r=catalogueDialogue("ar","offers","reels",choices,chatSalesRequirements(input,"reels"));
 assert.match(r.reply,/٣٬٠٠٠ جنيه/);assert.doesNotMatch(r.reply,/٥٬٠٠٠|١٬٨٦٠/);
});

test("current offers rank attainable prices first and mark options above prior budget",()=>{
 const input=q("عايز ساعتين لوكيشن ومعايا الف جنيه","رد","اى العروض المتاحة حاليا");
 assert.equal(priorCatalogueBudget(input),1000);
 const r=catalogueDialogue("ar","offers","catalog",choices,undefined,priorCatalogueBudget(input));
 assert.ok(r.reply.indexOf("٤٠٠ جنيه")<r.reply.indexOf("١٬٤٥٠ جنيه"));assert.match(r.reply,/فوق ميزانيتك/);
 assert.equal(priorCatalogueBudget(q("عايز ساعتين لوكيشن ومعايا الف جنيه","رد","نغير الموضوع","تمام","العروض الحالية")),null);
});
test("a correction after a valid unchanged answer asks a targeted question rather than repeating",()=>{
 const input=q("اي العروض المتاحة حاليا");
 const current=catalogueDialogue("ar","offers","catalog",choices).reply;
 assert.equal(repairFollowup(input,false,"التوافر بيتأكد من شاشة الحجز",current),null);
 assert.match(repairFollowup(input,false,current,current)!,/عروض نفس الخدمة.*ميزانيتك.*كل عروض/);
});

import {budgetAdvice} from "../src/lib/bulbul-catalogue-dialogue";
test("budget advice distinguishes exact price gaps from missing tiers and never invents rates",()=>{
 const request={kind:"recommend",locale:"ar",service:"location",intent:"session",quantity:2,budget:600} as const;
 const a=budgetAdvice("ar",request,choices)!;
 assert.match(a,/١٥٠ جنيه/);assert.match(a,/٤٠٠ جنيه/);assert.doesNotMatch(a,/ريلز/);
 assert.equal(budgetAdvice("ar",{...request,budget:1000},choices),null);
 assert.match(budgetAdvice("ar",request,choices.filter(c=>c.id!=="loc2"))!,/مش لاقي سعر/);
});

import {salesDialogue} from "../src/lib/bulbul-intent";
test("Egyptian and English edits preserve the requested unit and new budget through closing",()=>{
 for(const [first,unit] of [["عايز 10 ريلز ومعايا 6000 جنيه","reels_count"],["عايز لوكيشن 4 ساعات ومعايا 2000 جنيه","session"]]){
  const i=salesDialogue(q(first,"رد","ده غالي","السعر 1","آخري ١٥٠٠ جنيه","رد","خليهم 2","رد","تمام يلا نحجز"));
  const rec=chatRecommendationInput(i)!;
  assert.equal(rec.intent,unit);assert.equal(rec.quantity,2);assert.equal(rec.budget,1500);
 }
 const en=salesDialogue(q("I need location rental for 4 hours","ok","my limit is 900","ok","make it 2","ok","let's book it"));
 assert.equal(chatRecommendationInput(en)?.budget,900);assert.equal(chatRecommendationInput(en)?.quantity,2);
});
test("do not infer purchases from reset, questions or a pause",()=>{
 const start="عايز 10 ريلز";
 for(const text of ["خليني أفكر","محتاج أفكر شوية","let me think"]){
  const i=salesDialogue(q(start,"رد",text));
  assert.deepEqual(socialReply(i)?.actions,[]);assert.equal(chatRecommendationInput(i),null);
 }
 assert.equal(salesDialogue(q(start,"رد","نغير الموضوع","رد","خليهم 5")).messages.at(-1)?.content,"خليهم 5");
 assert.equal(salesDialogue(q(start,"رد","500 جنيه؟")).messages.at(-1)?.content,"500 جنيه؟");
});
test("negotiation branches keep scope and the original service",()=>{
 for(const text of ["نقلل العدد","نفس العدد"]){
 const input=salesDialogue(q("عايز 10 ريلز ومعايا 6000 جنيه","رد","ده غالي","رد",text));
 assert.deepEqual(chatTopics("customer",input),["reels"]);
 if(text==="نفس العدد")assert.equal(chatRecommendationInput(input)?.quantity,10);
 else assert.equal(catalogueIntent(input.messages.at(-1)!.content),"alternatives");
 }
});
