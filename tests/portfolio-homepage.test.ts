import {test} from "node:test";import assert from "node:assert/strict";import {homepageVisibility,pinnedOrder,recentOrder,combineHomepageWork,combineHomepageShowcase,missingHomeCategories,HOMEPAGE_WORK_LIMIT} from "../src/lib/portfolio-homepage";
test("home excludes drafts and hidden projects, pins manually and orders other projects by publication date",()=>{assert.deepEqual(homepageVisibility,{publishedAt:{not:null},hiddenFromHome:false});assert.deepEqual(pinnedOrder[0],{position:"asc"});assert.deepEqual(recentOrder[0],{publishedAt:"desc"});});
test("homepage fills remaining slots with recent work and caps at six",()=>{assert.equal(HOMEPAGE_WORK_LIMIT,6);assert.deepEqual(combineHomepageWork(["p2","p1"],["new","old","older","fourth","fifth"]),["p2","p1","new","old","older","fourth"]);assert.deepEqual(combineHomepageWork([],["new","old"]),["new","old"]);assert.deepEqual(combineHomepageWork([1,2,3,4,5,6,7],[8]),[1,2,3,4,5,6]);});

const work=(id:string,slug:string)=>({id,category:{slug}});
test("homepage reserves available slots for core categories without displacing pins",()=>{
 const pins=[work("p1","commercial"),work("p2","reels")],recent=[work("r1","reels"),work("r2","reels"),work("r3","reels"),work("r4","reels"),work("r5","reels"),work("r6","reels")];
 const fallback=[work("pod","podcast"),work("photo","photography")];
 assert.deepEqual(missingHomeCategories(pins,recent),["podcast","photography"]);
 assert.deepEqual(combineHomepageShowcase(pins,recent,fallback).map(p=>p.id),["p1","p2","pod","photo","r1","r2"]);
});
test("homepage keeps all six pins, never duplicates, and does not invent missing work",()=>{
 const pins=Array.from({length:6},(_,i)=>work("p"+i,"reels"));
 assert.deepEqual(missingHomeCategories(pins,[]),[]);
 assert.deepEqual(combineHomepageShowcase(pins,[],[work("pod","podcast")]),pins);
 const only=work("real","reels");
 assert.deepEqual(combineHomepageShowcase([only],[only],[]),[only]);
});
