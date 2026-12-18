import {currentCancellationHours} from "../src/lib/cancellation-policy";
import assert from "node:assert/strict";
import { randomUUID,randomInt } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { createBooking, getAvailableSlots } from "../src/lib/booking-actions";
import { verifyPreviewEnvironment } from "../src/lib/deployment";
import { depositFor } from "../src/lib/types";
import { getDepositPolicy } from "../src/lib/deposit-policy";

export async function runStagingStabilityQA() {
 if(process.env.VOCK_STAGING_STABILITY_TEST!=="20261204")return;
 if(process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!=="vock-portfolio-v2"||
 process.env.STAGING_DATABASE_HOST!=="ep-gentle-pond-betbuasj.c-9.us-east-2.aws.neon.tech"||
 process.env.STAGING_DATABASE_NAME!=="vock_staging"||process.env.STAGING_DATABASE_USER!=="vock_staging_runtime")throw new Error("Isolated staging only");
 verifyPreviewEnvironment();
 const marker="QA-STABILITY-"+randomUUID(), email=marker.toLowerCase()+"@example.invalid";
 const day=(i:number)=>new Date(Date.UTC(2099,9,10+i)).toISOString().slice(0,10);
 try {
 const identity=await prisma.$queryRaw<{db:string;role:string}[]>`SELECT current_database() AS db,current_user AS role`;
 assert.equal(identity[0].db,"vock_staging");assert.equal(identity[0].role,"vock_staging_runtime");
 assert.equal(await prisma.booking.count({where:{date:{gte:new Date(day(0)),lt:new Date(day(15))},status:{not:"cancelled"}}}),0);
 const sets=await prisma.set.findMany({where:{isActive:true},take:2,select:{id:true}});
 const tier=await prisma.pricingTier.findFirstOrThrow({where:{hours:1,category:{key:"location",isActive:true}},include:{category:true}});
 assert.equal(sets.length,2);
 const policy=await getDepositPolicy();
 const cancellationHours=await currentCancellationHours(prisma);
 const base={categoryId:tier.categoryId,tierHours:1,customerName:marker,customerPhone:"01000000000",customerEmail:email,startTime:"12:00",expectedPrice:tier.price,expectedDeposit:depositFor(tier.price,"location",policy),expectedCancellationHours:cancellationHours};
 const input=(i:number,date:string,key=randomUUID())=>({...base,customerPhone:"010"+String(randomInt(0,100000000)).padStart(8,"0"),customerEmail:key+"@example.invalid",setId:sets[i%2].id,date,requestKey:key});
 type Input=ReturnType<typeof input>;
 const elapsed:number[]=[];
 async function attempt(v:Input){
  const started=Date.now();
  try {return await createBooking(v);}
  catch(e){if(e instanceof Error&&/outside a request scope/i.test(e.message))return {committedWithoutBrowserCookie:true};throw e;}
  finally {elapsed.push(Date.now()-started);}
 }
 const raceInputs=Array.from({length:10},(_,i)=>input(i,day(0)));
 const race=await Promise.all(raceInputs.map(attempt));
 const winner=await prisma.booking.findMany({where:{customerName:marker,date:new Date(day(0))}});
 assert.equal(winner.length,10);
 assert((await getAvailableSlots(sets[0].id,day(0),1)).find(s=>s.time==="12:00")?.available);
 await prisma.booking.update({where:{id:winner[0].id},data:{status:"confirmed"}});
 const after=await getAvailableSlots(sets[1].id,day(0),1);
 assert.equal(after.find(s=>s.time==="13:00")?.available,false);
 assert.equal(after.find(s=>s.time==="14:00")?.available,true);
 assert.equal(race.filter(x=>"error" in x).length,0);
 const separate=Array.from({length:6},(_,i)=>input(i,day(i+1)));
 await Promise.all(separate.map(attempt));
 assert.equal(await prisma.booking.count({where:{customerName:marker,date:{gte:new Date(day(1)),lte:new Date(day(6))}}}),6);
 const duplicate=input(0,day(7));
 const duplicateResults=await Promise.all([attempt(duplicate),attempt(duplicate),attempt(duplicate)]);
 assert(duplicateResults.every(r=>!("error" in r)));
 assert.equal(await prisma.booking.count({where:{requestKey:duplicate.requestKey}}),1);
 const changed=await attempt({...duplicate,customerName:marker+"-different"});assert("error" in changed);
 const available=await Promise.all(Array.from({length:12},(_,i)=>getAvailableSlots(sets[i%2].id,day(0),1)));
 assert(available.every(slots=>slots.find(s=>s.time==="12:00")?.available===false));
 const sorted=elapsed.slice().sort((a,b)=>a-b);
 console.log("STAGING STABILITY QA:",JSON.stringify({sameSlotRequests:10,accepted:10,rejected:0,confirmed:1,distinctSlots:6,duplicateRequests:3,duplicateRows:1,changedReplayRejected:true,availabilityReads:12,medianMs:sorted[Math.floor(sorted.length/2)],maxMs:sorted[sorted.length-1]}));
 } finally {
 try {
 await prisma.booking.deleteMany({where:{customerName:marker,customerEmail:{endsWith:"@example.invalid"}}});
 const left=await prisma.booking.count({where:{customerName:marker}});
 console.log("STAGING STABILITY QA CLEANUP:",left);assert.equal(left,0);
 } finally {await prisma.$disconnect();}
 }
}
