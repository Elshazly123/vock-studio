import test from "node:test";
import assert from "node:assert/strict";
import {parseChat,chatTopics} from "../src/lib/chat-policy";
import {depositRequest,salesDialogue,chatRecommendationInput} from "../src/lib/bulbul-intent";
import {depositReply,socialReply} from "../src/lib/bulbul-personality";
import {recommendSales} from "../src/lib/sales-assistant-policy";
const q=(...texts:string[])=>salesDialogue(parseChat({locale:"ar",messages:texts.map((content,i)=>({role:i%2?"assistant":"user",content}))})!);
const policy={standardPercent:20,lowLocationPercent:50,minimumAmount:0,locationThreshold:1000};
for(const [service,label] of [["location","لوكيشن"],["reels","ريلز"],["podcast","بودكاست"]] as const){
 for(const hours of [1,2,4,6])for(const price of [400,999,1000,1450]){
 test("deposit "+service+" "+hours+"h "+price,()=>{
  const chat=q("كام عربون حجز "+label+" "+hours+" ساعات");
  const req=depositRequest(chat)!;
  assert.equal(req.quantity,hours);assert.equal(req.service,service);
  const result=recommendSales(req,[{id:"qa-location",key:service,label,labelEn:label,includes:[],includesEn:[],tiers:[{id:"tier",hours,price,original:price}]}],[],policy,"");
  const expected=price*(service==="location"&&price<1000?0.5:0.2);
  const money=(v:number)=>new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(v);
  const r=depositReply(chat,result,hours);
  assert.ok(r.reply.includes("العربون المتوقع "+money(expected)+" جنيه"));
  assert.ok(r.reply.includes("المتبقي "+money(price-expected)+" جنيه"));
  assert.equal(depositReply(chat,result,hours+1).actions[0].kind,"quote");
 });
 }
}
test("single hour from reported customer wording",()=>assert.equal(depositRequest(q("كام عربون حجز لوكيشن ساعة؟"))?.quantity,1));
test("follow-up deposit ignores earlier assistant figures",()=>assert.equal(depositRequest(q("عايز أحجز ساعتين بودكاست","٨ ساعات","والعربون؟"))?.quantity,2));
for(const s of ["عربون لوكيشن نص ساعة","عربون لوكيشن 2 ساعات ولا 4 ساعات","دفعت عربون لوكيشن ساعة","عربون باقة 10 ساعات ريلز","عربون لوكيشن ساعة مع خصم"])test(s,()=>assert.equal(depositRequest(q(s)),null));
test("cancel and stop",()=>{
 assert.ok(chatTopics("customer",q("ينفع ألغي حجز الاستوديو؟")).includes("policy"));
 assert.deepEqual(socialReply(q("عايز أحجز ساعتين","طيب","لا خلاص مش هحجز"))?.actions,[]);
});
test("one hour at a hard cap",()=>assert.equal(chatRecommendationInput(q("محتاج ساعة ريلز بحد أقصى 1000 جنيه"))?.budget,1000));
for(const text of ["عربون لوكيشن 1.5 ساعة","عربون لوكيشن ساعة ونص","عربون لوكيشن ساعتين ولا 3 ساعات"])test("avoid partial duration "+text,()=>assert.equal(depositRequest(q(text)),null));
