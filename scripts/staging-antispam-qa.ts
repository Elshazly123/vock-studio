import {currentCancellationHours} from "../src/lib/cancellation-policy";
import assert from "node:assert/strict";
import {randomUUID,randomInt} from "node:crypto";
import {prisma} from "../src/lib/prisma";
import {verifyPreviewEnvironment} from "../src/lib/deployment";
import {createBooking,joinWaitlist} from "../src/lib/booking-actions";
import {takePublicLimit,rateKey,PUBLIC_WINDOW_MS,MAX_UNVERIFIED_BOOKINGS} from "../src/lib/public-limits";
import {depositFor} from "../src/lib/types";
import {getDepositPolicy} from "../src/lib/deposit-policy";

export async function runStagingAntispamQA(){
 if(process.env.VOCK_STAGING_ANTISPAM_TEST!=="20261204")return;
 if(process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!=="vock-portfolio-v2"||
 process.env.STAGING_DATABASE_HOST!=="ep-gentle-pond-betbuasj.c-9.us-east-2.aws.neon.tech"||
 process.env.STAGING_DATABASE_NAME!=="vock_staging"||process.env.STAGING_DATABASE_USER!=="vock_staging_runtime")throw new Error("Isolated staging only");
 verifyPreviewEnvironment();
 const marker="QA-ANTISPAM-"+randomUUID(),email=marker.toLowerCase()+"@example.invalid",phone="010"+String(randomInt(0,100000000)).padStart(8,"0");
 const now=new Date(),bucket=Math.floor(now.getTime()/PUBLIC_WINDOW_MS);
 const keys=[rateKey("qa-burst",marker,bucket),rateKey("qa-burst",marker,bucket+1)];
 for(const b of [bucket,bucket+1])for(const [scope,key] of [["booking-phone",phone],["booking-email",email],["waitlist-phone",phone]])keys.push(rateKey(scope,key,b));
 const day=(n:number)=>new Date(Date.UTC(2099,8,10+n)).toISOString().slice(0,10);
 try{
 const identity=await prisma.$queryRaw<{db:string;role:string}[]>`SELECT current_database() AS db,current_user AS role`;
 assert.equal(identity[0].db,"vock_staging");assert.equal(identity[0].role,"vock_staging_runtime");
 assert.equal(await prisma.booking.count({where:{date:{gte:new Date(day(0)),lt:new Date(day(10))},status:{not:"cancelled"}}}),0);
 assert.equal(await prisma.booking.count({where:{OR:[{customerPhone:phone},{customerEmail:email}]}}),0);
 const set=await prisma.set.findFirstOrThrow({where:{isActive:true}});
 const tier=await prisma.pricingTier.findFirstOrThrow({where:{hours:1,category:{key:"location",isActive:true}}});
 const p=await getDepositPolicy();
 const cancellationHours=await currentCancellationHours(prisma);
 const attempts=await Promise.all(Array.from({length:12},()=>takePublicLimit("qa-burst",marker,5,now)));
 assert.equal(attempts.filter(Boolean).length,5);
 assert(await takePublicLimit("qa-burst",marker,5,new Date(now.getTime()+PUBLIC_WINDOW_MS)));
 const input=(i:number)=>({setId:set.id,categoryId:tier.categoryId,tierHours:1,date:day(i),startTime:"12:00",customerName:marker,customerPhone:phone,customerEmail:email,expectedPrice:tier.price,expectedDeposit:depositFor(tier.price,"location",p),expectedCancellationHours:cancellationHours,requestKey:randomUUID()});
 async function attempt(v:ReturnType<typeof input>){
  try{return await createBooking(v);}
  catch(e){if(e instanceof Error&&/outside a request scope/i.test(e.message))return {committedWithoutBrowserCookie:true};throw e;}
 }
 const first=input(0);
 assert(!("error" in await attempt(first)));
 assert(!("error" in await attempt(first)));
 assert.equal(await prisma.booking.count({where:{requestKey:first.requestKey}}),1);
 const rest=await Promise.all([1,2,3,4].map(i=>attempt(input(i))));
 assert.equal(rest.filter(x=>!("error" in x)).length,MAX_UNVERIFIED_BOOKINGS-1);
 assert.equal(await prisma.booking.count({where:{customerName:marker,status:"pending_deposit"}}),MAX_UNVERIFIED_BOOKINGS);
 const row=await prisma.booking.findUniqueOrThrow({where:{requestKey:first.requestKey}});
 await prisma.booking.update({where:{id:row.id},data:{status:"cancelled"}});
 assert(!("error" in await attempt(input(5))));
 const w={setId:set.id,date:day(8),customerName:marker,customerPhone:phone};
 const wait=await Promise.all([joinWaitlist(w),joinWaitlist(w),joinWaitlist(w)]);
 assert(wait.every(x=>x.ok));
 assert.equal(await prisma.waitlistEntry.count({where:{customerName:marker,customerPhone:phone}}),1);
 console.log("STAGING ANTISPAM QA:",JSON.stringify({atomicAttempts:12,allowed:5,blocked:7,newWindow:true,replayPreserved:true,maxOpen:MAX_UNVERIFIED_BOOKINGS,parallelExtraBlocked:2,cancelReleases:true,waitlistDuplicates:3,waitlistRows:1}));
 }finally{
 try{
 await prisma.booking.deleteMany({where:{customerName:marker,customerEmail:email}});
 await prisma.waitlistEntry.deleteMany({where:{customerName:marker,customerPhone:phone}});
 await prisma.publicRateLimit.deleteMany({where:{id:{in:keys}}});
 const left=await prisma.booking.count({where:{customerName:marker}})+await prisma.waitlistEntry.count({where:{customerName:marker}});
 console.log("STAGING ANTISPAM QA CLEANUP:",left);assert.equal(left,0);
 }finally{await prisma.$disconnect();}
 }
}
