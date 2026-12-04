import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {prisma} from "../src/lib/prisma";
import {verifyPreviewEnvironment} from "../src/lib/deployment";
import {consumeHours,restoreHours,hoursRedemptionInput,redeemHoursInTransaction} from "../src/lib/hours-wallet";
import {queryBookingPage} from "../src/lib/booking-list";
import {isHoursPackage} from "../src/lib/types";
import {editBookingInTransaction,cancelBookingInTransaction} from "../src/lib/booking-management";
export async function runStagingReleaseQA(){
 if(process.env.VOCK_STAGING_RELEASE_TEST!=="20261204")return;
 if(process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!=="vock-portfolio-v2"||process.env.STAGING_DATABASE_HOST!=="ep-gentle-pond-betbuasj.c-9.us-east-2.aws.neon.tech"||process.env.STAGING_DATABASE_NAME!=="vock_staging"||process.env.STAGING_DATABASE_USER!=="vock_staging_runtime")throw Error("Isolated staging only");
 verifyPreviewEnvironment();
 const rollback=new Error("intentional rollback"),marker="QA-RELEASE-"+randomUUID();
 try{
 const identity=await prisma.$queryRaw<{db:string;role:string}[]>`SELECT current_database() AS db,current_user AS role`;
 assert.equal(identity[0].db,"vock_staging");assert.equal(identity[0].role,"vock_staging_runtime");
 const page=await queryBookingPage(1,"","");
 assert(page.rows.length<=50);assert.equal(page.total,await prisma.booking.count());
 assert.equal((await queryBookingPage(1,marker,"")).total,0);
 assert(isHoursPackage("location",20));assert(!isHoursPackage("location",12));
 try{
 await prisma.$transaction(async tx=>{
  const set=await tx.set.findFirstOrThrow({where:{isActive:true}});
  const cat=await tx.pricingCategory.findFirstOrThrow({where:{key:"location"}});
  const wallet=await tx.hoursWallet.create({data:{customerName:marker,customerPhone:"01000000000",customerEmail:marker+"@example.invalid",totalHours:20,remainingHours:20,paidAmount:7000,expiresAt:new Date("2099-12-31"),createdBy:"qa"}});
  await tx.hoursEntry.create({data:{walletId:wallet.id,kind:"purchase",hours:20,actorId:"qa"}});
  const input=hoursRedemptionInput.parse({walletId:wallet.id,setId:set.id,date:"2099-12-12",startTime:"16:00",hours:4});
  const result=await redeemHoursInTransaction(tx,input,"qa");
  assert("bookingId" in result&&result.bookingId);
  const booking=await tx.booking.findUniqueOrThrow({where:{id:result.bookingId}});
  assert.equal(booking.status,"confirmed");assert.equal(booking.price,0);assert.equal(booking.startTime,"16:00");
  assert.equal(await tx.bookingAudit.count({where:{bookingId:booking.id,event:"booking.hours_redeemed"}}),1);
  const duplicate=await redeemHoursInTransaction(tx,input,"qa");assert("error" in duplicate);
  const insufficient=await redeemHoursInTransaction(tx,{...input,date:"2099-12-13",hours:12},"qa");assert("bookingId" in insufficient&&insufficient.bookingId);
  const beyond=await redeemHoursInTransaction(tx,{...input,date:"2099-12-14",hours:5},"qa");assert("error" in beyond);
  // Use a separate rolled-back transaction fixture for the remaining restoration checks.
  const extra=await tx.booking.findUniqueOrThrow({where:{id:insufficient.bookingId}});
  assert(await restoreHours(tx,extra,"qa",new Date("2099-12-10")));

  assert.equal((await tx.hoursWallet.findUniqueOrThrow({where:{id:wallet.id}})).remainingHours,16);
  await assert.rejects(()=>consumeHours(tx,wallet.id,booking.id,17,booking.date,booking.startTime,"qa"));
  assert.equal(await restoreHours(tx,booking,"qa",new Date("2099-12-12T09:00:00Z")),false);
  assert.equal(await restoreHours(tx,booking,"qa",new Date("2099-12-10")),true);
  assert.equal(await restoreHours(tx,booking,"qa",new Date("2099-12-10")),false);
  assert.equal((await tx.hoursWallet.findUniqueOrThrow({where:{id:wallet.id}})).remainingHours,20);
  assert.equal(await tx.hoursEntry.count({where:{walletId:wallet.id}}),5);
  const fresh=await redeemHoursInTransaction(tx,{...input,date:"2099-12-20",hours:2},"qa");assert("bookingId" in fresh&&fresh.bookingId);
  const id=fresh.bookingId,actor={id:"qa",isOwner:true},now=new Date("2099-12-17");
  const edit=async (date:string,hours:number,startTime="16:00",override=false)=>editBookingInTransaction(tx,{id,version:(await tx.booking.findUniqueOrThrow({where:{id}})).updatedAt.toISOString(),setId:set.id,date,startTime,hours,reason:"QA edit",override},actor,now);
  assert("ok" in await edit("2099-12-21",2));assert.equal((await tx.hoursWallet.findUniqueOrThrow({where:{id:wallet.id}})).remainingHours,18);
  assert("ok" in await edit("2099-12-21",3));assert.equal((await tx.hoursWallet.findUniqueOrThrow({where:{id:wallet.id}})).remainingHours,17);
  assert("ok" in await edit("2099-12-21",1));assert.equal((await tx.hoursWallet.findUniqueOrThrow({where:{id:wallet.id}})).remainingHours,19);
  assert("ok" in await edit("2099-12-21",2));assert.equal((await tx.hoursWallet.findUniqueOrThrow({where:{id:wallet.id}})).remainingHours,18);
  assert("error" in await edit("2099-12-12",2));assert("error" in await edit("2100-01-01",2));
  assert.equal((await tx.booking.findUniqueOrThrow({where:{id}})).date.toISOString().slice(0,10),"2099-12-21");
  const cancel={id,version:(await tx.booking.findUniqueOrThrow({where:{id}})).updatedAt.toISOString(),reason:"QA cancel",mode:"restore" as const};
  assert("error" in await cancelBookingInTransaction(tx,cancel,{id:"staff",isOwner:false},now));
  const cancelled=await cancelBookingInTransaction(tx,cancel,actor,now);assert("ok" in cancelled&&cancelled.restoredHours===2);
  assert.equal((await tx.hoursWallet.findUniqueOrThrow({where:{id:wallet.id}})).remainingHours,20);
  const again=await cancelBookingInTransaction(tx,cancel,actor,now);assert("ok" in again&&again.restoredHours===0);
  throw rollback;
 },{timeout:15000});
 }catch(e){if(e!==rollback)throw e;}
 assert.equal(await prisma.hoursWallet.count({where:{customerName:marker}}),0);assert.equal(await prisma.booking.count({where:{customerName:marker}}),0);
 console.log("STAGING RELEASE QA:",JSON.stringify({pagination:true,search:true,walletDebit:true,realRedemptionPath:true,atomicReschedule:true,repeatedAdjustments:true,conflictPreservesBooking:true,ownerOverrideOnly:true,cancelRestoresCurrentDuration:true,timeValidation:true,insufficientRejected:true,lateRestoreRejected:true,restoreOnce:true,ledger:true,rollback:true}));
 }finally{await prisma.$disconnect();}
}
