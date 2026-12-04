import assert from "node:assert/strict";
import {randomUUID,randomInt} from "node:crypto";
import {performance} from "node:perf_hooks";
import {prisma} from "../src/lib/prisma";
import {verifyPreviewEnvironment} from "../src/lib/deployment";
import {createBooking} from "../src/lib/booking-actions";
import {rateKey,PUBLIC_WINDOW_MS} from "../src/lib/public-limits";
import {depositFor} from "../src/lib/types";
import {getDepositPolicy} from "../src/lib/deposit-policy";
import {currentCancellationHours} from "../src/lib/cancellation-policy";
export async function runStagingWriteLoadQA(){
 if(process.env.VOCK_STAGING_WRITE_LOAD_TEST!=="20261204")return;
 if(process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!=="vock-portfolio-v2"||process.env.STAGING_DATABASE_HOST!=="ep-gentle-pond-betbuasj.c-9.us-east-2.aws.neon.tech"||process.env.STAGING_DATABASE_NAME!=="vock_staging"||process.env.STAGING_DATABASE_USER!=="vock_staging_runtime")throw Error("Isolated staging only");
 verifyPreviewEnvironment();
 const marker="QA-WRITELOAD-"+randomUUID(),keys:string[]=[];
 const bucket=Math.floor(Date.now()/PUBLIC_WINDOW_MS);
 try{
 const identity=await prisma.$queryRaw<{db:string;role:string}[]>`SELECT current_database() AS db,current_user AS role`;
 assert.equal(identity[0].db,"vock_staging");assert.equal(identity[0].role,"vock_staging_runtime");
 const sets=await prisma.set.findMany({where:{isActive:true},select:{id:true}});assert(sets.length>1);
 const tier=await prisma.pricingTier.findFirstOrThrow({where:{hours:1,category:{key:"location",isActive:true}}});
 const policy=await getDepositPolicy();
 const cancellationHours=await currentCancellationHours(prisma);
 const dates=["2099-08-10","2099-08-11","2099-08-12"];
 assert.equal(await prisma.booking.count({where:{date:{gte:new Date(dates[0]),lt:new Date("2099-08-13")},status:{not:"cancelled"}}}),0);
 const phones=new Set<string>();
 for(const [j,n] of [25,50,100].entries()){
  const inputs=Array.from({length:n},(_,i)=>{
   let phone:string;do{phone="010"+String(randomInt(0,100000000)).padStart(8,"0");}while(phones.has(phone));phones.add(phone);
   const email=randomUUID()+"@example.invalid";
   for(const b of [bucket,bucket+1]){keys.push(rateKey("booking-phone",phone,b),rateKey("booking-email",email,b));}
   return {setId:sets[i%sets.length].id,categoryId:tier.categoryId,tierHours:1,date:dates[j],startTime:"12:00",customerName:marker,customerPhone:phone,customerEmail:email,expectedPrice:tier.price,expectedDeposit:depositFor(tier.price,"location",policy),expectedCancellationHours:cancellationHours,requestKey:randomUUID()};
  });
  const wall=performance.now();
  const results=await Promise.all(inputs.map(async v=>{
   const t=performance.now();let outcome="accepted";
   try{const r=await createBooking(v);if("error" in r)outcome="rejected";}
   catch(e){if(!(e instanceof Error&&/outside a request scope/i.test(e.message)))outcome="technical_error";}
   return {outcome,ms:Math.round(performance.now()-t)};
  }));
  const count=await prisma.booking.count({where:{customerName:marker,date:new Date(dates[j])}});
  assert.equal(count,1);
  const times=results.map(r=>r.ms).sort((a,b)=>a-b);
  const technicalErrors=results.filter(r=>r.outcome==="technical_error").length;
  console.log("STAGING WRITE LOAD QA:",JSON.stringify({requests:n,persisted:count,accepted:results.filter(r=>r.outcome==="accepted").length,rejected:results.filter(r=>r.outcome==="rejected").length,technicalErrors,p95Ms:times[Math.ceil(n*.95)-1],maxMs:times[n-1],wallMs:Math.round(performance.now()-wall)}));
  assert.equal(technicalErrors,0,"Unexpected errors during concurrent booking requests");
  assert.equal(results.filter(r=>r.outcome==="accepted").length,1);
  assert.equal(results.filter(r=>r.outcome==="rejected").length,n-1);
 }
 }finally{
 try{
 await prisma.booking.deleteMany({where:{customerName:marker,customerEmail:{endsWith:"@example.invalid"}}});
 if(keys.length)await prisma.publicRateLimit.deleteMany({where:{id:{in:keys}}});
 const remaining=await prisma.booking.count({where:{customerName:marker}});console.log("STAGING WRITE LOAD QA CLEANUP:",remaining);assert.equal(remaining,0);
 }finally{await prisma.$disconnect();}
 }
}
