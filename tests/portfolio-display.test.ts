import assert from "node:assert/strict";
import {test} from "node:test";
import {groupPortfolio,splitPortfolioFormat,projectFormat,orderedCollections,collectionPreview} from "../src/lib/portfolio-display";
test("collections preserve category and project order without dropping entries",()=>{
 const p=[{id:"a",category:{id:"pod",slug:"podcast"},orientation:"landscape"},{id:"b",category:{id:"reels",slug:"reels"},orientation:"portrait"},{id:"c",category:{id:"pod",slug:"podcast"},orientation:"portrait"}];
 const groups=groupPortfolio(p);assert.deepEqual(groups.map(g=>g.projects.map(x=>x.id)),[["a","c"],["b"]]);
 assert.deepEqual(splitPortfolioFormat(groups[0].projects).vertical.map(x=>x.id),["c"]);
});
test("photo-only and mixed projects use real assets",()=>{
 assert.deepEqual(projectFormat({orientation:"portrait",videoUrl:null,assets:[{kind:"image"},{kind:"image"}]}),{video:false,portrait:true,photos:2});
 assert.deepEqual(projectFormat({orientation:"landscape",videoUrl:null,assets:[{kind:"video"},{kind:"image"}]}),{video:true,portrait:false,photos:1});
});

test("core sections stay ordered and additional categories retain configured order",()=>{
 assert.deepEqual(orderedCollections([{slug:"commercial",position:0},{slug:"photography",position:2},{slug:"podcast",position:9},{slug:"custom",position:1},{slug:"reels",position:3}]).map(x=>x.slug),["podcast","reels","photography","commercial","custom"]);
});
test("overview keeps bounded previews without dropping works in a filtered collection",()=>{
 const projects=Array.from({length:12},(_,i)=>({id:i,orientation:i<6?"landscape":"portrait"}));
 const overview=collectionPreview(projects,"reels",false);assert.equal(overview.wide.length,2);assert.equal(overview.vertical.length,4);
 assert.equal(collectionPreview(projects,"photography",false).wide.length,3);
 const full=collectionPreview(projects,"reels",true);assert.equal(full.wide.length+full.vertical.length,12);
});
