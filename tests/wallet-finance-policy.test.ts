import test from "node:test";
import assert from "node:assert/strict";
import {walletRefundLimit,walletCashTotals} from "../src/lib/wallet-finance-policy";
test("prepaid refunds are capped by unconsumed hours and actual net paid",()=>{
 assert.equal(walletRefundLimit(100001,100001,20,7),35000);
 assert.equal(walletRefundLimit(100001,1000,20,7),1000);
 assert.equal(walletRefundLimit(100000,100000,20,0),0);
 assert.equal(walletRefundLimit(100000,100000,20,21),0);
 assert.equal(walletRefundLimit(100000,100001,20,20),0);
 assert.equal(walletRefundLimit(100000,100000,20,20),100000);
});
test("collection report counts prepaid sales once and separates refunds",()=>{
 assert.deepEqual(walletCashTotals(50000,2000,700000,150000),{payments:750000,refunds:152000,net:598000});
 assert.throws(()=>walletCashTotals(50000,-1,700000,150000));
});
