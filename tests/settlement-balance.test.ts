import {test} from "node:test";
import assert from "node:assert/strict";
import {settlementBalance} from "../src/lib/booking-finance";
test("settlement separates outstanding amounts from excess payments",()=>{
 assert.deepEqual(settlementBalance(75000,40000),{dueCents:35000,overpaidCents:0});
 assert.deepEqual(settlementBalance(40000,75000),{dueCents:0,overpaidCents:35000});
 assert.deepEqual(settlementBalance(40000,40000),{dueCents:0,overpaidCents:0});
 assert.deepEqual(settlementBalance(0,40000),{dueCents:0,overpaidCents:40000});
});
test("settlement rejects corrupted or fractional ledgers",()=>{
 for(const [price,net] of [[100,-1],[-1,0],[100,0.5],[NaN,0],[100,Infinity]])assert.throws(()=>settlementBalance(price,net));
});
