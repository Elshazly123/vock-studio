import assert from "node:assert/strict";
import { test } from "node:test";
import { depositFor,DEFAULT_DEPOSIT_POLICY } from "../src/lib/types";
test("deposit default boundaries and custom policy",()=>{
 assert.equal(depositFor(400,"location"),200);
 assert.equal(depositFor(999,"location"),499.5);
 assert.equal(depositFor(1000,"location"),200);
 assert.equal(depositFor(400,"podcast"),80);
 const p={...DEFAULT_DEPOSIT_POLICY,standardPercent:30,lowLocationPercent:60,locationThreshold:800,minimumAmount:150};
 assert.equal(depositFor(400,"location",p),240);
 assert.equal(depositFor(800,"location",p),240);
 assert.equal(depositFor(400,"reels",p),150);
 assert.equal(depositFor(50,"reels",p),50);
 assert.equal(depositFor(0,"location",p),0);
 assert.equal(depositFor(0.01,"location"),0.01);
});
