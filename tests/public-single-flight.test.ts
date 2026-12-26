import assert from "node:assert/strict";
import {test} from "node:test";
import {publicSingleFlight} from "../src/lib/public-single-flight";
test("parallel anonymous reads overlap without multiplying database queries",async()=>{
 let calls=0;let done!: (n:number)=>void;
 const read=publicSingleFlight(()=>{calls++;return new Promise<number>(resolve=>{done=resolve})});
 const batch=Array.from({length:40},()=>read());
 await Promise.resolve();assert.equal(calls,1);done(9);
 assert.deepEqual(await Promise.all(batch),Array(40).fill(9));
 const next=read();await Promise.resolve();assert.equal(calls,2);done(10);assert.equal(await next,10);
});
test("a rejected read is shared but never retained as a cached failure",async()=>{
 let calls=0;const read=publicSingleFlight(async()=>{if(++calls===1)throw new Error("temporary");return 2;});
 assert.deepEqual((await Promise.allSettled([read(),read()])).map(x=>x.status),["rejected","rejected"]);
 assert.equal(calls,1);assert.equal(await read(),2);assert.equal(calls,2);
});
