import assert from "node:assert/strict";
import {test} from "node:test";
import {chatScope,type ChatInput} from "../src/lib/chat-policy";
import {salesDialogue,chatRecommendationInput} from "../src/lib/bulbul-intent";
import {managementIntent} from "../src/lib/bulbul-management";
import {groundedShortReply} from "../src/lib/bulbul-personality";
const q=(...texts:string[]):ChatInput=>({locale:"ar",messages:texts.flatMap((content,i)=>[...(i?[{role:"assistant" as const,content:"السعر 99999"}]:[]),{role:"user" as const,content}])});
for(const [start,service,intent,qty] of [
 ["عايز 10 ريلز","reels","reels_count",10],["عايز لوكيشن 4 ساعات","location","session",4],["عايز بودكاست ساعتين","podcast","session",2],["I want 5 reels","reels","reels_count",5],["I need location rental for 3 hours","location","session",3]
] as const){
 for(const change of ["آخري ٢٥٠٠ جنيه","حدي 2500","ميزانيتي 2500","معايا ٢٥٠٠","my limit is 2500","2500 EGP","مش هقدر ادفع اكتر من 2500 جنيه","السقف 2500","بحد أقصى 2500","my budget is 2500"]){
 test("sale "+start+" / "+change,()=>{
 const r=chatRecommendationInput(salesDialogue(q(start,"ده غالي",change,"تمام يلا نحجز")));
 assert.deepEqual([r?.service,r?.intent,r?.quantity,r?.budget],[service,intent,qty,2500]);
 });
 }
}
for(const [intent,items] of Object.entries({
 plan:["خطة اليوم","رتب الشغل","اعمل ايه النهارده","daily plan","رتب يومي","قسملي شغل النهارده"],
 priority:["أهم قرار","أول حاجة","first step","top issue","أبدأ بإيه","ايه أهم حاجة"],
 goals:["التارجت","هدف الشهر","monthly target","ناقصنا كام على الهدف","وصلنا لكام من المستهدف","نسبة تحقيق الهدف"],
 growth:["ازاي نزود المبيعات","نرفع التحصيل","increase bookings","عايز مبيعات أكتر","عايز أكبر الحجوزات","ازاي نبيع اكتر"],
 diagnosis:["حلل المبيعات","ليه الحجوزات قلت","حلل التحصيل","فين الخلل في المبيعات","تحليل أداء الفريق","حلل الحجوزات"]
})){
 for(const question of items)test("manager "+question,()=>{
 assert.equal(managementIntent(question),intent);assert.equal(chatScope("owner",q(question)),"business");
 });
}
for(const n of [100,250,375,400,500,600,750,1200,1800,2500]){
 const facts=[{label:"لوكيشن",value:n+" جنيه"}];
 test("verified "+n,()=>assert.ok(groundedShortReply("لوكيشن "+n+" جنيه",facts)));
 test("unverified "+n,()=>assert.equal(groundedShortReply("لوكيشن "+(n+1)+" جنيه",facts),false));
}
