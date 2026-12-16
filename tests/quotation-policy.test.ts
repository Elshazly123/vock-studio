import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateQuote, PACKAGE_PRESETS, effectiveQuoteStatus } from "../src/lib/quotation-policy";
test("all approved package prices and reference amounts",()=>{
 assert.deepEqual(PACKAGE_PRESETS.map(p=>[p.standard,p.offer]),[[3180000,1560000],[4770000,1848000],[6360000,2022000],[4380000,2142000],[6570000,2520000],[8760000,2754000],[4044000,3235200],[5508000,4406400]]);
});
test("discount, deposit and balance",()=>{
 assert.deepEqual(calculateQuote([{quantity:1,unitPrice:3180000}],1620000,20),{subtotal:3180000,discount:1620000,total:1560000,deposit:312000,balance:1248000});
});
test("reject invalid pricing",()=>{
 for(const discount of [-1,101,0.5]) assert.throws(()=>calculateQuote([{quantity:1,unitPrice:100}],discount,20));
 assert.throws(()=>calculateQuote([{quantity:0,unitPrice:100}],0,20));
 assert.throws(()=>calculateQuote([{quantity:1,unitPrice:100}],0,101));
});
test("expiry does not invalidate accepted offers",()=>{
 const past=new Date("2026-01-01"),now=new Date("2026-01-02");
 assert.equal(effectiveQuoteStatus("sent",past,now),"expired");
 assert.equal(effectiveQuoteStatus("accepted",past,now),"accepted");
});

test("40 hour offer is 20 percent off two 20-hour offers",()=>{ for (const [base,large] of [[PACKAGE_PRESETS[2],PACKAGE_PRESETS[6]],[PACKAGE_PRESETS[5],PACKAGE_PRESETS[7]]]) { assert.equal(large.standard,base.offer*2); assert.equal(large.offer*5,large.standard*4); } });
