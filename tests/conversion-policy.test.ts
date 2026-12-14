import {test} from "node:test";
import assert from "node:assert/strict";
import {conversionSource,conversionEvent,conversionRate,conversionId} from "../src/lib/conversion-policy";
test("only coarse campaign source is recorded, not full URL or arbitrary UTM",()=>{
 assert.equal(conversionSource("IG","","https://vockstudio.com"),"instagram");
 assert.equal(conversionSource("person@example.com","","https://vockstudio.com"),"other");
 assert.equal(conversionSource(null,"https://www.facebook.com/a?secret=x","https://vockstudio.com"),"facebook");
 assert.equal(conversionSource(null,"https://notfacebook.com/a","https://vockstudio.com"),"other");
 assert.equal(conversionSource(null,"https://vockstudio.com/sets","https://vockstudio.com"),"direct");
});
test("public milestones exclude administrative, recovery and confirmation paths",()=>{
 assert.equal(conversionEvent("/portfolio/real-work"),"portfolio");
 assert.equal(conversionEvent("/book/qa-set-a"),"booking");
 for(const path of ["/admin","/admin/login","/book/access","/book/confirm/123","/api/health","/policy"])assert.equal(conversionEvent(path),null);
});
test("conversion is based on distinct confirmed sessions; zero denominator safe",()=>{
 assert.equal(conversionRate(3,100),3);assert.equal(conversionRate(0,0),0);
 assert.equal(conversionId.test("12345678-1234-4234-8234-123456789abc"),true);
});
