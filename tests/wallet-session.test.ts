import test from "node:test";
import assert from "node:assert/strict";
import {signWalletSession,verifyWalletSession,addWalletGrant,selectWalletGrants,WALLET_SESSION_MAX} from "../src/lib/wallet-session";
const key="qa-secret-not-used-in-production-123456",now=10000;
const initial={exp:now+1800,grants:[{id:"first",version:1}]};
test("linked wallet session signed, scope-bound, expiration enforced",()=>{
 const token=signWalletSession(initial,key,now);
 assert.deepEqual(verifyWalletSession(token,key,now),initial);
 assert.equal(verifyWalletSession(token,key+"x",now),null);
 assert.equal(verifyWalletSession(token, key,initial.exp),null);
 const [body,sig]=token.split(".");
 const modified=Buffer.from(JSON.stringify({...initial,grants:[{id:"another",version:1}]})).toString("base64url");
 assert.equal(verifyWalletSession(modified+"."+sig,key,now),null);
 assert.notEqual(body,modified);
});
test("adding code does not extend session, duplicate grants replace safely",()=>{
 const second=addWalletGrant(initial,{id:"second",version:2})!;
 assert.equal(second.exp,initial.exp);assert.equal(second.grants.length,2);
 assert.equal(addWalletGrant(second,{id:"second",version:3})!.grants.length,2);
 const full={...initial,grants:Array.from({length:WALLET_SESSION_MAX},(_,i)=>({id:"w"+i,version:1}))};
 assert.equal(addWalletGrant(full,{id:"extra",version:1}),null);
});
test("filter removes rotated grants and prevents visibility across phones",()=>{
 const s={...initial,grants:[{id:"first",version:1},{id:"second",version:1},{id:"stale",version:1}]};
 const rows=[{walletId:"first",version:1,wallet:{customerPhone:"01000000000"}},{walletId:"second",version:1,wallet:{customerPhone:"01111111111"}},{walletId:"stale",version:2,wallet:{customerPhone:"01000000000"}},{walletId:"unlinked",version:1,wallet:{customerPhone:"01000000000"}}];
 assert.deepEqual(selectWalletGrants(s,rows).map(r=>r.walletId),["first"]);
});
