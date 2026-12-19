import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {prisma} from "../src/lib/prisma";
import {verifyPreviewEnvironment} from "../src/lib/deployment";
import {getAvailableSlots} from "../src/lib/booking-actions";
import {activeBookings,blockedDays,isFutureBookingSlot,overlaps,overlapsBlockedDay,conflictsWithTurnover} from "../src/lib/booking-rules";
import {DAILY_SLOTS} from "../src/lib/types";

async function legacy(setId:string,date:string,hours:number){
 const [blocked,existing]=await Promise.all([blockedDays(prisma,setId,date),activeBookings(prisma,date)]);
 const now=new Date();
 return DAILY_SLOTS.map(time=>{
    const reason=!isFutureBookingSlot(date,time,now)?"past":overlapsBlockedDay(time,hours,blocked)?"closed":
      existing.some(other=>overlaps(time,hours,other))?"booked":
      existing.some(other=>conflictsWithTurnover(time,hours,other))?"turnover":"";
    return {time,available:!reason,reason};
  });
}
const percentile=(sorted:number[],p:number)=>sorted[Math.max(0,Math.ceil(sorted.length*p)-1)]??0;
export async function runStagingLoadQA(){
 if(process.env.VOCK_STAGING_LOAD_TEST!=="20261204")return;
 if(process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!=="vock-portfolio-v2"||
 process.env.STAGING_DATABASE_HOST!=="ep-gentle-pond-betbuasj.c-9.us-east-2.aws.neon.tech"||
 process.env.STAGING_DATABASE_NAME!=="vock_staging"||process.env.STAGING_DATABASE_USER!=="vock_staging_runtime")throw new Error("Isolated staging only");
 verifyPreviewEnvironment();
 try{
 const identity=await prisma.$queryRaw<{db:string;role:string}[]>`SELECT current_database() AS db,current_user AS role`;
 assert.equal(identity[0].db,"vock_staging");assert.equal(identity[0].role,"vock_staging_runtime");
 const sets=await prisma.set.findMany({where:{isActive:true},select:{id:true},orderBy:{id:"asc"}});
 assert(sets.length>=2);
 const dates=["2026-12-05","2099-10-05","2099-10-06","2099-10-07"];
 const inputs=Array.from({length:100},(_,i)=>({setId:sets[i%sets.length].id,date:dates[i%dates.length],hours:[1,2,4,8][Math.floor(i/4)%4]}));
 const expected=new Map<string,Awaited<ReturnType<typeof legacy>>>();
 for(const v of inputs.slice(0,28)){
  const k=JSON.stringify(v);
  if(!expected.has(k))expected.set(k,await legacy(v.setId,v.date,v.hours));
  assert.deepEqual(await getAvailableSlots(v.setId,v.date,v.hours),expected.get(k));
 }
 // Warm both implementations before measuring. Same workload, bounded read-only requests.
 await Promise.all(inputs.slice(0,5).map(v=>getAvailableSlots(v.setId,v.date,v.hours)));
 await Promise.all(inputs.slice(0,5).map(v=>legacy(v.setId,v.date,v.hours)));
 async function wave(n:number,mode:"baseline"|"optimized"){
  const started=performance.now();
  const result=await Promise.allSettled(inputs.slice(0,n).map(async v=>{
   const t=performance.now();
   const data=await (mode==="baseline"?legacy:getAvailableSlots)(v.setId,v.date,v.hours);
   assert.equal(data.length,DAILY_SLOTS.length);
   return Math.round(performance.now()-t);
  }));
  const times=result.flatMap(r=>r.status==="fulfilled"?[r.value]:[]).sort((a,b)=>a-b);
  return {requests:n,mode,successful:times.length,errors:n-times.length,p50Ms:percentile(times,.5),p95Ms:percentile(times,.95),maxMs:times[times.length-1]??0,wallMs:Math.round(performance.now()-started)};
 }
 for(const n of [25,50,100]){
  const baseline=await wave(n,"baseline");
  const optimized=await wave(n,"optimized");
  console.log("STAGING LOAD QA:",JSON.stringify({baseline,optimized}));
  if(optimized.errors>0)throw new Error("Optimized availability load returned errors");
 }
 console.log("STAGING LOAD QA PARITY:",JSON.stringify({cases:28,invalidSetRejected:(await getAvailableSlots("qa-nonexistent-set","2099-10-05",1)).length===0,readOnly:true}));
 }finally{await prisma.$disconnect();}
}
