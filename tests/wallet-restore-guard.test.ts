import {test} from "node:test";
import assert from "node:assert/strict";
import {canRestoreHours,restoreHours} from "../src/lib/hours-wallet";
import type {Prisma} from "@prisma/client";
test("restoring hours never exceeds original package",()=>{
 assert.equal(canRestoreHours(20,18,2),true);
 assert.equal(canRestoreHours(20,18,3),false);
 assert.equal(canRestoreHours(20,20,1),false);
 assert.equal(canRestoreHours(20,-1,2),false);
 assert.equal(canRestoreHours(20,10,0),false);
 assert.equal(canRestoreHours(20,10,1.5),false);
});
function mock(remainingHours:number,count:number,alreadyRestored=false){
 let writes=0,entries=0;
 const tx={
  hoursEntry:{findFirst:async({where}:{where:{kind:string}})=>where.kind==="redeem"?{walletId:"wallet"}:alreadyRestored?{id:"old"}:null,create:async()=>{entries++;}},
  booking:{findUniqueOrThrow:async()=>({tierHours:3})},
  hoursWallet:{findUniqueOrThrow:async()=>({totalHours:20,remainingHours}),updateMany:async()=>{writes++;return {count};}}
 } as unknown as Prisma.TransactionClient;
 return {tx,counts:()=>({writes,entries})};
}
const booking={id:"booking",date:new Date("2030-01-02T00:00:00Z"),startTime:"12:00"};
const now=new Date("2030-01-01T00:00:00Z");
test("overflow aborts before wallet or ledger write",async()=>{
 const m=mock(18,1);
 await assert.rejects(restoreHours(m.tx,booking,"owner",now,24));
 assert.deepEqual(m.counts(),{writes:0,entries:0});
});
test("concurrent change aborts before ledger write",async()=>{
 const m=mock(17,0);
 await assert.rejects(restoreHours(m.tx,booking,"owner",now,24));
 assert.deepEqual(m.counts(),{writes:1,entries:0});
});
test("valid restore credits once and repeat does not write",async()=>{
 const m=mock(17,1);
 assert.equal(await restoreHours(m.tx,booking,"owner",now,24),true);
 assert.deepEqual(m.counts(),{writes:1,entries:1});
 const repeat=mock(20,1,true);
 assert.equal(await restoreHours(repeat.tx,booking,"owner",now,24),false);
 assert.deepEqual(repeat.counts(),{writes:0,entries:0});
});
