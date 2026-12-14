import {test} from "node:test";
import assert from "node:assert/strict";
import {publicIndexing,jsonLd,seoText} from "../src/lib/seo";
import {servicePages,servicePath,findService} from "../src/lib/seo-services";
test("search indexing is restricted to production",()=>{assert.equal(publicIndexing({VERCEL_ENV:"production"}),true);for(const env of [{},{VERCEL_ENV:"preview"},{VERCEL_ENV:"production",VOCK_VPS_REHEARSAL:"1"}])assert.equal(publicIndexing(env),false);});
test("each service has distinct crawlable Arabic and English routes and content",()=>{const paths=servicePages.flatMap(s=>[servicePath(s.slug,"ar"),servicePath(s.slug,"en")]);assert.equal(new Set(paths).size,8);assert.equal(findService("unknown"),undefined);for(const s of servicePages){assert.ok(s.ar.title&&s.en.title&&s.ar.description&&s.en.description);assert.notEqual(s.ar.title,s.en.title);}});
test("JSON LD escapes script markup and snippets are bounded",()=>{assert.ok(!jsonLd({name:"</script>"}).includes("<"));assert.equal(seoText("a".repeat(180)).length,160);});
