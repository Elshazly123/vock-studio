import {test} from "node:test";
import assert from "node:assert/strict";
import {publicIndexing,jsonLd,seoText} from "../src/lib/seo";
import {servicePages,servicePath,findService} from "../src/lib/seo-services";
test("search indexing is restricted to production",()=>{assert.equal(publicIndexing({VERCEL_ENV:"production"}),true);for(const env of [{},{VERCEL_ENV:"preview"},{VERCEL_ENV:"production",VOCK_VPS_REHEARSAL:"1"}])assert.equal(publicIndexing(env),false);});
test("each service has distinct crawlable Arabic and English routes and content",()=>{const paths=servicePages.flatMap(s=>[servicePath(s.slug,"ar"),servicePath(s.slug,"en")]);assert.equal(new Set(paths).size,8);assert.equal(findService("unknown"),undefined);for(const s of servicePages){assert.ok(s.ar.title&&s.en.title&&s.ar.description&&s.en.description);assert.notEqual(s.ar.title,s.en.title);}});
test("JSON LD escapes script markup and snippets are bounded",()=>{assert.ok(!jsonLd({name:"</script>"}).includes("<"));assert.equal(seoText("a".repeat(180)).length,160);});

import {canonicalPublicUrl,languageAlternates,publicMetadata,breadcrumbData} from "../src/lib/seo";
import {explicitRouteLocale,localizedPublicPath,basePublicPath} from "../src/lib/public-language";
test("stable Arabic routes preserve public-only paths and query selections; service routes remain compatible",()=>{
 for(const path of ["/","/sets","/pricing","/portfolio","/policy","/sets/real-set","/portfolio/real-work"]){
  const ar=localizedPublicPath(path,"ar");assert.equal(explicitRouteLocale(ar),"ar");assert.equal(basePublicPath(ar),path);assert.equal(localizedPublicPath(ar,"en"),path);
  assert.equal(languageAlternates(path)?.["ar-EG"],"https://vockstudio.com"+ar);
  assert.equal(canonicalPublicUrl(path,"en"),"https://vockstudio.com"+path);
 }
 assert.equal(localizedPublicPath("/pricing?service=location#prices","ar"),"/ar/pricing?service=location#prices");
 assert.equal(localizedPublicPath("/en/services/studio-rental-cairo","ar"),"/services/studio-rental-cairo");
 assert.equal(explicitRouteLocale("/services/podcast-studio-cairo"),"ar");
 assert.equal(explicitRouteLocale("/en/services/podcast-studio-cairo"),"en");
 for(const p of ["/admin","/quote/secret","/book/confirm/secret","/portfolio/upload/secret","/api/health","/ar/admin","/ar/portfolio/upload/secret"]){assert.equal(localizedPublicPath(p,"ar"),p);assert.equal(explicitRouteLocale(p),undefined);}
});
test("localized production metadata has self-canonical, reciprocal alternatives and no duplicate branding; preview has no canonical",()=>{
 const old=process.env.VERCEL_ENV,oldQA=process.env.VOCK_VPS_REHEARSAL;
 try{
  process.env.VERCEL_ENV="production";delete process.env.VOCK_VPS_REHEARSAL;
  const ar=publicMetadata("/pricing","الأسعار","وصف عربي","ar"),en=publicMetadata("/pricing","Pricing","English description","en");
  assert.equal(ar.alternates?.canonical,"https://vockstudio.com/ar/pricing");
  assert.equal(en.alternates?.canonical,"https://vockstudio.com/pricing");
  assert.deepEqual(ar.alternates?.languages,en.alternates?.languages);
  assert.deepEqual(en.title,{absolute:"Pricing | VOCK Studio"});
  const bread=breadcrumbData([{name:"Home",path:"/"},{name:"Pricing",path:"/pricing"}],"ar");
  assert.equal(bread.itemListElement[1].item,"https://vockstudio.com/ar/pricing");
  process.env.VERCEL_ENV="preview";
  const preview=publicMetadata("/pricing","Pricing","Description","en");assert.equal(preview.alternates,undefined);assert.deepEqual(preview.robots,{index:false,follow:false});
 }finally{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;if(oldQA===undefined)delete process.env.VOCK_VPS_REHEARSAL;else process.env.VOCK_VPS_REHEARSAL=oldQA;}
});
