import test from "node:test";
import assert from "node:assert/strict";
import {createAdmissionGate} from "../src/lib/booking-admission";
test("booking admission limits concurrency and releases a slot on failure",async()=>{
 const gate=createAdmissionGate(3,20,1000);
 let running=0,max=0;const order:number[]=[];
 const results=await Promise.allSettled(Array.from({length:12},(_,i)=>gate(async()=>{
  running++;max=Math.max(max,running);order.push(i);
  try{await new Promise(r=>setTimeout(r,5));if(i===2)throw new Error("fixture");return i;}finally{running--;}
 })));
 assert.equal(max,3);assert.deepEqual(order,Array.from({length:12},(_,i)=>i));assert.equal(results.filter(r=>r.status==="rejected").length,1);
 assert.equal(await gate(async()=>42),42);
});
test("bounded booking queue expires and rejects overflow without leaking slots",async()=>{
 const gate=createAdmissionGate(1,1,15);
 let release!:()=>void;
 const first=gate(()=>new Promise<void>(r=>{release=r;}));
 await Promise.resolve(); const second=gate(async()=>1);const wait=assert.rejects(second,/expired/);
 await assert.rejects(gate(async()=>2),/queue full/);
 await wait;release();await first;
 assert.equal(await gate(async()=>3),3);
});
