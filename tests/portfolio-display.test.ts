import assert from "node:assert/strict";
import {test} from "node:test";
import {groupPortfolio,splitPortfolioFormat,projectFormat} from "../src/lib/portfolio-display";
test("collections preserve category and project order without dropping entries",()=>{
 const p=[{id:"a",category:{id:"pod",slug:"podcast"},orientation:"landscape"},{id:"b",category:{id:"reels",slug:"reels"},orientation:"portrait"},{id:"c",category:{id:"pod",slug:"podcast"},orientation:"portrait"}];
 const groups=groupPortfolio(p);assert.deepEqual(groups.map(g=>g.projects.map(x=>x.id)),[["a","c"],["b"]]);
 assert.deepEqual(splitPortfolioFormat(groups[0].projects).vertical.map(x=>x.id),["c"]);
});
test("photo-only and mixed projects use real assets",()=>{
 assert.deepEqual(projectFormat({orientation:"portrait",videoUrl:null,assets:[{kind:"image"},{kind:"image"}]}),{video:false,portrait:true,photos:2});
 assert.deepEqual(projectFormat({orientation:"landscape",videoUrl:null,assets:[{kind:"video"},{kind:"image"}]}),{video:true,portrait:false,photos:1});
});
