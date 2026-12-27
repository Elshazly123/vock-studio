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

import {conversionChannel,conversionEntry} from "../src/lib/conversion-policy";
test("fixed traffic channels distinguish tagged paid from organic and never keep arbitrary medium",()=>{
 assert.equal(conversionChannel("instagram","paid_social",true),"paid");
 assert.equal(conversionChannel("google","cpc",true),"paid");
 assert.equal(conversionChannel("google",null,false),"organic");
 assert.equal(conversionChannel("instagram","organic_social",true),"organic");
 assert.equal(conversionChannel("instagram",null,false),"social");
 assert.equal(conversionChannel("instagram",null,true),"unclassified");
 assert.equal(conversionChannel("whatsapp","messaging",true),"messaging");
 assert.equal(conversionChannel("google","someone@example.com",true),"unclassified");
 assert.equal(conversionChannel("direct",null,false),"direct");
});
test("Arabic paths share coarse entry and event classification without identifying URLs",()=>{
 assert.equal(conversionEntry("/ar"),"home");
 assert.equal(conversionEntry("/ar/pricing"),"pricing");
 assert.equal(conversionEntry("/ar/sets/qa-set-a"),"sets");
 assert.equal(conversionEvent("/ar/portfolio/example"),"portfolio");
 assert.equal(conversionEvent("/services/podcast-studio-cairo"),"service");
 for(const path of ["/portfolio/upload","/portfolio/cover","/portfolio/media","/quote/secret","/book/confirm/secret","/admin","/ar/policy"]){assert.equal(conversionEvent(path),null);}
});

import {CONVERSION_EVENTS} from "../src/lib/conversion-policy";
test("assistant path and fixed events are measured without including arbitrary request details",()=>{assert.equal(conversionEntry("/assistant"),"assistant");assert.equal(conversionEvent("/assistant"),"assistant");assert.equal(conversionEvent("/api/assistant"),null);for(const event of ["assistant_result","assistant_booking","assistant_quote"] as const)assert.ok(CONVERSION_EVENTS.includes(event));});
