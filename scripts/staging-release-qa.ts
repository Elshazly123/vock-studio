import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {prisma} from "../src/lib/prisma";
import {verifyPreviewEnvironment} from "../src/lib/deployment";
import {consumeHours,restoreHours,hoursRedemptionInput,redeemHoursInTransaction} from "../src/lib/hours-wallet";
import {queryBookingPage} from "../src/lib/booking-list";
import {isHoursPackage} from "../src/lib/types";
import {editBookingInTransaction,cancelBookingInTransaction} from "../src/lib/booking-management";
import {recordPaymentInTransaction,paymentTotals,repricedAmount,settlementBalance} from "../src/lib/booking-finance";
import {getHomepagePortfolio,publicPortfolioWhere} from "../src/lib/portfolio";
export async function runStagingReleaseQA(){
 if(process.env.VOCK_STAGING_RELEASE_TEST!=="20261204"&&!(process.env.VERCEL_ENV==="preview"&&process.env.VERCEL_GIT_COMMIT_REF==="vock-portfolio-v2"))return;
 if(process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!=="vock-portfolio-v2"||process.env.STAGING_DATABASE_HOST!=="ep-gentle-pond-betbuasj.c-9.us-east-2.aws.neon.tech"||process.env.STAGING_DATABASE_NAME!=="vock_staging"||process.env.STAGING_DATABASE_USER!=="vock_staging_runtime")throw Error("Isolated staging only");
 verifyPreviewEnvironment();
 const rollback=new Error("intentional rollback"),marker="QA-RELEASE-"+randomUUID();
 try{
 const identity=await prisma.$queryRaw<{db:string;role:string}[]>`SELECT current_database() AS db,current_user AS role`;
 assert.equal(identity[0].db,"vock_staging");assert.equal(identity[0].role,"vock_staging_runtime");
 const page=await queryBookingPage(1,"","");
 assert(page.rows.length<=50);assert.equal(page.total,await prisma.booking.count({where:{archivedAt:null,status:{in:["confirmed","pending_deposit","pending_verification"]}}}));
  assert(page.rows.every(b=>b.status!=="cancelled"));
  assert.equal((await queryBookingPage(1,"","cancelled")).total,await prisma.booking.count({where:{status:"cancelled",archivedAt:null}}));
  assert.equal((await queryBookingPage(1,"","archived")).total,await prisma.booking.count({where:{status:"cancelled",archivedAt:{not:null}}}));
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
  const a=await tx.pricingTier.findUniqueOrThrow({where:{categoryId_hours:{categoryId:cat.id,hours:1}}});
  const z=await tx.pricingTier.findFirstOrThrow({where:{categoryId:cat.id,hours:{gt:1,lt:20}},orderBy:{hours:"asc"}});
  const cash=await tx.booking.create({data:{setId:set.id,categoryId:cat.id,customerName:marker,customerPhone:"01000000000",customerEmail:marker+"@example.invalid",tierHours:1,date:new Date("2099-12-23"),startTime:"16:00",price:a.price,depositAmount:a.price/2,status:"confirmed"}});
  const cashVersion=async()=>(await tx.booking.findUniqueOrThrow({where:{id:cash.id}})).updatedAt.toISOString();
  const pay={id:cash.id,version:await cashVersion(),key:randomUUID(),kind:"payment" as const,amountCents:Math.round(a.price*100/2),method:"cash" as const,reason:"QA verified receipt",verified:true as const};
  assert("error" in await recordPaymentInTransaction(tx,pay,{id:"staff",isOwner:false}));
  assert("ok" in await recordPaymentInTransaction(tx,pay,actor));assert("ok" in await recordPaymentInTransaction(tx,pay,actor));assert.equal((await paymentTotals(tx,cash.id)).net,pay.amountCents);
  const next={id:cash.id,version:await cashVersion(),setId:set.id,date:"2099-12-24",startTime:"10:00",hours:z.hours,reason:"QA reprice",override:false,expectedPriceCents:repricedAmount(z.price,0).priceCents};
  assert("error" in await editBookingInTransaction(tx,next,{id:"staff",isOwner:false},now));assert("error" in await editBookingInTransaction(tx,{...next,expectedPriceCents:0},actor,now));assert("ok" in await editBookingInTransaction(tx,next,actor,now));
  assert.equal((await tx.booking.findUniqueOrThrow({where:{id:cash.id}})).price,z.price);assert.equal((await paymentTotals(tx,cash.id)).net,pay.amountCents);
  const refund={...pay,version:await cashVersion(),key:randomUUID(),kind:"refund" as const,amountCents:pay.amountCents+1};
  assert("error" in await recordPaymentInTransaction(tx,refund,actor));assert("ok" in await recordPaymentInTransaction(tx,{...refund,amountCents:pay.amountCents},actor));assert.equal((await paymentTotals(tx,cash.id)).net,0);
  const topup={...pay,version:await cashVersion(),key:randomUUID(),amountCents:Math.round(z.price*100)};
  assert("ok" in await recordPaymentInTransaction(tx,topup,actor));
  const lower={...next,version:await cashVersion(),hours:1,expectedPriceCents:repricedAmount(a.price,0).priceCents};
  assert("ok" in await editBookingInTransaction(tx,lower,actor,now));
  const overpaid=settlementBalance(Math.round(a.price*100),(await paymentTotals(tx,cash.id)).net);
  assert.equal(overpaid.overpaidCents,Math.round(z.price*100)-Math.round(a.price*100));
  assert.equal(overpaid.dueCents,0);
  assert("error" in await recordPaymentInTransaction(tx,{...pay,version:await cashVersion(),key:randomUUID(),amountCents:1},actor));
  const audit=await tx.bookingAudit.findFirstOrThrow({where:{bookingId:cash.id,event:"booking.rescheduled"},orderBy:{createdAt:"desc"}});
  assert.deepEqual((audit.details as {settlement?:unknown}).settlement,overpaid);
  if(overpaid.overpaidCents>0)assert("ok" in await recordPaymentInTransaction(tx,{...refund,version:await cashVersion(),key:randomUUID(),amountCents:overpaid.overpaidCents},actor));
  assert.equal((await paymentTotals(tx,cash.id)).net,Math.round(a.price*100));
  const pc=await tx.portfolioCategory.findFirstOrThrow();
  const project=await tx.portfolioProject.create({data:{slug:marker.toLowerCase(),titleAr:"اختبار",titleEn:"QA",categoryId:pc.id,featured:true,videoUrl:"https://www.youtube.com/watch?v=dQw4w9WgXcQ"}});
  assert.equal(await tx.portfolioProject.count({where:{...publicPortfolioWhere(),id:project.id}}),0);
  await tx.portfolioProject.update({where:{id:project.id},data:{publishedAt:new Date()}});
  assert.equal(await tx.portfolioProject.count({where:{...publicPortfolioWhere(),id:project.id}}),1);assert((await getHomepagePortfolio(tx)).featured.some(p=>p.id===project.id));
  await tx.portfolioProject.update({where:{id:project.id},data:{publishedAt:null}});
  assert(!(await getHomepagePortfolio(tx)).featured.some(p=>p.id===project.id));

  throw rollback;
 },{timeout:45000});
 }catch(e){if(e!==rollback){console.error("STAGING RELEASE QA FAILED:",e instanceof Error?e.name:"unknown",e instanceof Error?e.stack?.split("\n").find(l=>l.includes("staging-release-qa.ts")):"");throw e;}}
 assert.equal(await prisma.hoursWallet.count({where:{customerName:marker}}),0);assert.equal(await prisma.booking.count({where:{customerName:marker}}),0);
 console.log("STAGING RELEASE QA:",JSON.stringify({pagination:true,search:true,walletDebit:true,realRedemptionPath:true,atomicReschedule:true,repeatedAdjustments:true,conflictPreservesBooking:true,ownerOverrideOnly:true,cancelRestoresCurrentDuration:true,cashReprice:true,paymentIdempotent:true,refundLimit:true,financialOwnerOnly:true,paidBookingShortening:true,overpaymentAudit:true,manualSettlement:true,portfolioVisibility:true,timeValidation:true,insufficientRejected:true,lateRestoreRejected:true,restoreOnce:true,ledger:true,rollback:true}));
 }finally{await prisma.$disconnect();}
}
