import {test} from "node:test";
import assert from "node:assert/strict";
import {publicSessionCategories,resolvePublicPackage,sessionDuration,selectedPublicService} from "../src/lib/public-package-catalog";
import {parseSet,hasStudioWhatsApp,type PricingCategoryData} from "../src/lib/types";
const group=(key:string,hours:number[]):PricingCategoryData=>({id:key,key,label:key,labelEn:key,includes:[],includesEn:[],tiers:hours.map(n=>({id:key+n,hours:n,price:100+n,original:200+n}))});
const categories=[group("location",[1,4,20,24,25]),group("reels",[1,2,20,24,25]),group("podcast",[2,10,15])];
test("public session tiers preserve source prices, hide contact-only credits and oversized durations",()=>{
 const result=publicSessionCategories(categories);
 assert.deepEqual(result[0].tiers.map(t=>t.hours),[1,4]);
 assert.deepEqual(result[1].tiers.map(t=>t.hours),[1,2,20,24]);
 assert.equal(result[0].tiers[1].price,104);assert.equal(result[0].tiers[1].original,204);
 assert.equal(categories[0].tiers.length,5);
});
test("only existing bookable catalog selections survive the path from pricing to a set",()=>{
 const ok=resolvePublicPackage(categories,"location","4");
 assert.equal(ok?.query,"?categoryId=location&hours=4");assert.equal(ok?.tier.price,104);
 for(const [id,hours] of [["location","20"],["location","3"],["unknown","1"],["location","01"],["location",["1"]],["location","25"],["location","1.5"],[["location"],"1"]])assert.equal(resolvePublicPackage(categories,id,hours),null);
 assert.equal(selectedPublicService(categories,"reels"),"reels");assert.equal(selectedPublicService(categories,["reels"]),undefined);
});
test("localized durations and safe catalog lists do not render duplicate Arabic dual units or invalid data",()=>{
 assert.equal(sessionDuration(2,"ar"),"ساعتين");assert.equal(sessionDuration(8,"ar"),"8 ساعات");assert.equal(sessionDuration(11,"ar"),"11 ساعة");assert.equal(sessionDuration(1,"en"),"1 hour");
 const set=parseSet({id:"1",slug:"test",name:"Test",tag:"",address:"",description:"",images:'["/a.jpg",null,5,{},""]',amenities:'["light",null]'});
 assert.deepEqual(set.images,["/a.jpg"]);assert.deepEqual(set.amenities,["light"]);
});

test("blank or malformed contact does not become a generic WhatsApp link",()=>{
 assert.equal(hasStudioWhatsApp(""),false);assert.equal(hasStudioWhatsApp("abc"),false);assert.equal(hasStudioWhatsApp("+20 1000000000"),true);
});
