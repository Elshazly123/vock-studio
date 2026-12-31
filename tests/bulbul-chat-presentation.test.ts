import test from "node:test";
import assert from "node:assert/strict";
import {compactMessage,compactVerifiedFact,explicitChatDetail} from "../src/lib/bulbul-chat-presentation";
test("a short reply stays intact",()=>{
 const content="تمام، جاهز أساعدك. إنت عامل إيه؟";
 assert.deepEqual(compactMessage(content,false,false),{lead:content,rest:""});
});
test("long manager analysis is expandable, with all evidence preserved",()=>{
 const content="الأولوية: متابعة العروض المفتوحة قبل انتهاء صلاحيتها.\n\nالسبب: يوجد خمس فرص تحتاج متابعة ويمكن مراجعتها من لوحة التحكم.\n\n"+"راجع كل عرض مع الموظف المسؤول، وسجل نتيجة المتابعة في النظام حتى يمكن مقارنة النتائج. ".repeat(4);
 const {lead,rest}=compactMessage(content,true,false);
 assert.ok(rest.length>0);assert.equal(lead.replace(/\s+/g," ")+" "+rest.replace(/\s+/g," ").trimEnd(),content.replace(/\s+/g," ").trimEnd());
 assert.equal(compactMessage(content,true,true).rest,"");
});
test("transactional terms are never hidden in short view",()=>{
 const content="السعر ٤٠٠ جنيه. الحجز بعد مراجعة الدفع. "+"راجع شروط الإلغاء المتفق عليها مع الفريق قبل اختيار الموعد. ".repeat(6);
 assert.deepEqual(compactMessage(content,false,false),{lead:content,rest:""});
});
test("explicit requests for details remain expanded, in either locale",()=>{
 for(const text of ["عايز تفاصيل الباقة","اشرح بالتفصيل","full report","Explain"])assert.equal(explicitChatDetail(text),true);
 assert.equal(explicitChatDetail("عايز ساعتين"),false);
});
test("exact verified price is shown once, while deposit, balance and description stay available",()=>{
 const fact={label:"لوكيشن ساعة",value:"٤٠٠ جنيه · عربون متوقع: ٢٠٠ جنيه · متبقي: ٢٠٠ جنيه · تصوير في الاستوديو · يشمل حسب الكتالوج: إضاءة"};
 const compact=compactVerifiedFact(fact,"لوكيشن ساعة بـ٤٠٠ جنيه. راجع الميعاد قبل الحجز.");
 assert.deepEqual(compact,{headline:"",price:"",terms:["عربون متوقع: ٢٠٠ جنيه","متبقي: ٢٠٠ جنيه"],details:["تصوير في الاستوديو","يشمل حسب الكتالوج: إضاءة"]});
 assert.equal(compactVerifiedFact(fact,"المدة مطابقة لطلبك.").price,"٤٠٠ جنيه");
 assert.equal(compactVerifiedFact(fact,"لوكيشن ساعة بـ٥٠٠ جنيه.").price,"٤٠٠ جنيه");
 assert.equal(compactVerifiedFact({label:"Note",value:"No verified availability"},"").price,"No verified availability");
});
