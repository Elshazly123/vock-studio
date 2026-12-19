import test from "node:test";
import assert from "node:assert/strict";
import {selectHomePricing} from "../src/lib/home-pricing-display";
const category=(key:string,tiers:{hours:number;price:number}[])=>({id:key,key,label:key,labelEn:key,tiers});
test("home prices exclude credits, invalid durations and invalid prices and use the lowest valid session",()=>{
 const location=category("location",[{hours:20,price:1},{hours:2,price:750},{hours:1,price:400},{hours:25,price:2},{hours:1.5,price:3},{hours:1,price:-1},{hours:1,price:NaN}]);
 const before=location.tiers.slice();
 assert.deepEqual(selectHomePricing([location]).map(({hours,price})=>({hours,price})),[{hours:1,price:400}]);
 assert.deepEqual(location.tiers,before);
});
test("zero prices are valid, equal prices choose shorter durations, and only four categories are displayed",()=>{
 const rows=[category("podcast",[{hours:3,price:0},{hours:1,price:0}]),category("empty",[]),...Array.from({length:5},(_,i)=>category("session"+i,[{hours:1,price:100}]))];
 const actual=selectHomePricing(rows);
 assert.equal(actual.length,4);
 assert.equal(actual[0].price,0);
 assert.equal(actual[0].hours,1);
 assert.ok(!actual.some(c=>c.key==="empty"));
});
