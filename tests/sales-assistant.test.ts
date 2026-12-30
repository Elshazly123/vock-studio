import test from "node:test";
import assert from "node:assert/strict";
import {parseSalesRequest,requestTopic,permittedCategories,recommendSales,classifyFaq,type RecommendationInput} from "../src/lib/sales-assistant-policy";
import type {Control} from "../src/lib/ai-foundation-policy";
import type {PricingCategoryData} from "../src/lib/types";
import type {ContactPackage} from "../src/lib/contact-package-catalog";
const input:RecommendationInput={kind:"recommend",locale:"en",service:"location",intent:"session",quantity:2,budget:750};
const c:PricingCategoryData={id:"qa-location",key:"location",label:"لوكيشن",labelEn:"Rental",includes:["سيت"],includesEn:["Set"],tiers:[{id:"one",hours:1,price:400,original:400},{id:"two",hours:2,price:750,original:750},{id:"four",hours:4,price:1450,original:1450},{id:"twenty",hours:20,price:6000,original:6000}]};
const reels:PricingCategoryData={...c,id:"qa-reels",key:"reels",label:"ريلز",labelEn:"Reels"};
const o:ContactPackage={id:"hours:qa",serviceKey:"location",unit:"hours",quantity:20,price:6000,name:"20 hour package",validityDays:30,sessionHours:null};
const reel:ContactPackage={id:"reels:qa",serviceKey:"reels",unit:"reels",quantity:5,price:3000,name:"5 reels",validityDays:null,sessionHours:3};
const policy={standardPercent:20,lowLocationPercent:50,locationThreshold:1000,minimumAmount:0};
const ctl:Control={managerEnabled:true,customerEnabled:true,managerTopics:["overview"],customerTopics:["catalog","location","reels"],modelMonthlyLimit:0,version:1};
const run=(partial:Partial<RecommendationInput>={},number="")=>recommendSales({...input,...partial},[c,reels],[o,reel,{...reel,id:"reels:ten",quantity:10,price:5000}],policy,number,new Date("2026-12-27T01:00:00Z"));
test("only structured recommendations and allowed topic data accepted",()=>{
 assert.deepEqual(parseSalesRequest(input),input);
 for(const bad of [{...input,price:1},{...input,quantity:0},{...input,quantity:25},{...input,budget:0},{...input,budget:1.2},{...input,budget:1e8},{...input,service:"finance"},{...input,intent:"reels_count"},{...input,service:"editing"},{...input,quantity:"2"},{kind:"faq",locale:"en",topic:"finance"},{kind:"faq",locale:"en",topic:"catalog",question:"secret"}])assert.equal(parseSalesRequest(bad),null);
 const r=parseSalesRequest({locale:"en",question:"location price for private@example.invalid"});
 assert.deepEqual(r,{kind:"faq",locale:"en",topic:"location"});assert.equal(requestTopic(input),"location");assert.equal(classifyFaq("عايز أستفسر عن العربون"),"policy");
});
test("session recommendation reads actual prices, live deposit and exact selection, never credit tiers",()=>{
 const r=run();assert.equal(r.status,"matched");assert.equal(r.options.length,1);assert.equal(r.options[0].price,750);assert.equal(r.options[0].quantity,2);assert.equal(r.options[0].deposit,375);assert.equal(r.options[0].balance,375);assert.equal(r.options[0].action.href,"/sets?categoryId=qa-location&hours=2");assert.equal(r.options[0].action.kind,"book");
 const g=run({locale:"ar",quantity:3,budget:1500});assert.equal(g.options[0].price,1450);assert.equal(g.options[0].deposit,290);assert.equal(g.options[0].action.href,"/ar/sets?categoryId=qa-location&hours=4");
 assert.equal(run({quantity:20,budget:null}).status,"no_match");
 const custom=recommendSales(input,[c],[],{...policy,lowLocationPercent:40},"");assert.equal(custom.options[0].deposit,300);
});
test("budget and duration are constraints, never lower duration or invent a discount",()=>{
 assert.equal(run({budget:749}).status,"over_budget");assert.deepEqual(run({budget:749}).options,[]);
 assert.equal(run({quantity:5,budget:100000}).status,"no_match");
 assert.equal(run({quantity:2,budget:null}).options[0].price,750);
});
test("hours packages and exact reel count require staff payment; no book/deposit",()=>{
 const r=run({intent:"hours_package",quantity:20,budget:null},"01000000000");
 assert.equal(r.options[0].price,6000);assert.equal(r.options[0].action.kind,"contact");assert.equal(r.options[0].deposit,null);assert.equal(r.options[0].balance,null);assert.match(r.options[0].action.href,/^https:\/\/wa\.me\//);
 const reelMatch=run({service:"reels",intent:"reels_count",quantity:5,budget:4000});
 assert.equal(reelMatch.options.length,1);assert.equal(reelMatch.options[0].price,3000);assert.equal(reelMatch.options[0].quantity,5);assert.match(reelMatch.options[0].description,/One shooting session/);assert.equal(reelMatch.options[0].action.kind,"contact");assert.match(reelMatch.options[0].action.href,/^\/pricing\?service=reels$/);
 assert.equal(run({service:"reels",intent:"reels_count",quantity:8,budget:null}).status,"no_match");
 assert.equal(run({intent:"hours_package",quantity:20,budget:5999}).status,"over_budget");
});
test("catalog permission excludes disabled and unknown services",()=>{
 const unknown={...c,key:"unknown-admin-discount",id:"hidden"};
 assert.deepEqual(permittedCategories([c,reels,unknown],{...ctl,customerTopics:["catalog","reels"]},"catalog").map(x=>x.key),["reels"]);
 assert.deepEqual(permittedCategories([c,reels],{...ctl,customerEnabled:false},"catalog"),[]);
 assert.deepEqual(permittedCategories([c,reels],ctl,"location").map(x=>x.key),["location"]);
});
test("custom quote is a review link, no invented quote, booking, payment or model",()=>{
 const r=run({service:"editing",intent:"custom",quantity:4,budget:2500},"01000000000");
 assert.equal(r.status,"custom");assert.equal(r.mode,"local");assert.deepEqual(r.options,[]);assert.equal(r.quote.external,true);
 const msg=new URL(r.quote.href).searchParams.get("text");assert.match(msg??"",/Editing/);assert.match(msg??"",/2,500 EGP/);
 assert.match(run({service:"editing",intent:"custom"}).quote.href,/^\/pricing\?service=editing#custom$/);
});

