import {currentCancellationHours} from "../src/lib/cancellation-policy";
import { randomUUID,randomInt } from "node:crypto";
import assert from "node:assert/strict";
import { verifyPreviewEnvironment } from "../src/lib/deployment";
import { prisma } from "../src/lib/prisma";
import { createBooking, validateCoupon } from "../src/lib/booking-actions";
import { depositFor } from "../src/lib/types";
import { activeCouponUses, couponExpiryAt } from "../src/lib/coupon-usage";

export async function runStagingPricingQA() {
 if (process.env.VOCK_STAGING_PRICING_TEST !== "20261204") return;
 if (process.env.VERCEL_ENV !== "preview" || process.env.VERCEL_GIT_COMMIT_REF !== "vock-portfolio-v2" ||
 process.env.STAGING_DATABASE_HOST !== "ep-gentle-pond-betbuasj.c-9.us-east-2.aws.neon.tech" ||
 process.env.STAGING_DATABASE_NAME !== "vock_staging" || process.env.STAGING_DATABASE_USER !== "vock_staging_runtime") throw new Error("Pricing QA requires isolated staging");
 verifyPreviewEnvironment();
 const marker = "QA-PRICE-"+randomUUID();
 const codes = ["PERCENT","FIXED","EXPIRED","DISABLED","LIMIT","OVER","FULL","LOW"].map(s=>marker.toUpperCase()+"-"+s);
 const report: Record<string, unknown> = {};
 let offset = 0;
 const nextDay = () => new Date(Date.UTC(2099,10,10 + offset++)).toISOString().slice(0,10);
 const expectedDeposit = (n:number,key="location") => Math.min(n,Math.ceil(Math.round(n*100)*(key==="location"&&n<1000?50:20)/100)/100);
 try {
  const identity = await prisma.$queryRaw<{db:string;role:string}[]>`SELECT current_database() AS db,current_user AS role`;
  assert.equal(identity[0].db,"vock_staging"); assert.equal(identity[0].role,"vock_staging_runtime");
  assert.equal(await prisma.booking.count({where:{date:{gte:new Date("2099-11-09"),lt:new Date("2099-12-02")},status:{not:"cancelled"}}}),0);
  const set = await prisma.set.findFirstOrThrow({where:{isActive:true}});
  const cancellationHours=await currentCancellationHours(prisma);
  const tiers = await prisma.pricingTier.findMany({where:{category:{isActive:true}},include:{category:true}});
  const base = tiers.find(t=>t.category.key==="location" && t.hours===1);
  assert(base);
  const p=base.price;
  await prisma.coupon.createMany({data:[
   {code:codes[0],type:"percent",value:25},
   {code:codes[1],type:"fixed",value:75},
   {code:codes[2],type:"fixed",value:50,expiresAt:new Date("2000-01-01")},
   {code:codes[3],type:"fixed",value:50,isActive:false},
   {code:codes[4],type:"fixed",value:50,usageLimit:1},
   {code:codes[5],type:"fixed",value:p+100},
   {code:codes[6],type:"percent",value:100},
   {code:codes[7],type:"fixed",value:p-100}
  ]});
  async function attempt(t:typeof base,code?:string,day=nextDay(),extra:Record<string,unknown>={}) {
   assert(t);
   const input={setId:set.id,categoryId:t.categoryId,tierHours:t.hours,customerName:marker,customerPhone:"010"+String(randomInt(0,100000000)).padStart(8,"0"),customerEmail:randomUUID()+"@example.invalid",date:day,startTime:"12:00",couponCode:code,expectedCancellationHours:cancellationHours,...extra};
   let error:string|undefined; let noRequest=false;
   try {const res=await createBooking(input); if("error" in res) error=res.error;}
   catch(e){if(e instanceof Error && /outside a request scope/i.test(e.message)) noRequest=true;else throw e;}
   const row=await prisma.booking.findFirst({where:{customerName:marker,date:new Date(day+"T00:00:00Z")}});
   if(row) assert(noRequest,"Expected absence of browser cookie context only after database commit");
   return {row,error};
  }
  let valid=0,unsupported=0;
  for(const tier of tiers){
   assert.equal(depositFor(tier.price,tier.category.key),expectedDeposit(tier.price,tier.category.key));
   const r=await attempt(tier);
   if(tier.hours>24||(tier.category.key==="location"&&tier.hours>=20)){assert(r.error && !r.row);unsupported++;continue;}
   assert(r.row);assert.equal(r.row.price,tier.price);assert.equal(r.row.depositAmount,expectedDeposit(tier.price,tier.category.key));assert.equal(r.row.discountAmount,0);valid++;
  }
  report.catalog={tiers:tiers.length,booked:valid,unsupported,depositChecks:tiers.length};
  for(const [index,discount] of [[0,Math.round(p*0.25)],[1,75],[5,p],[6,p],[7,p-100]]){
   const quote=await validateCoupon(codes[index].toLowerCase(),p);
   assert("discount" in quote);assert.equal(quote.discount,discount);assert.equal(quote.finalPrice,p-discount);
   const r=await attempt(base,codes[index].toLowerCase());assert(r.row);
   assert.equal(r.row.price,p-discount);assert.equal(r.row.discountAmount,discount);assert.equal(r.row.depositAmount,expectedDeposit(p-discount));
  }
  report.validCouponCases=5;
  for(const code of [codes[2],codes[3],marker+"-UNKNOWN"]){
   assert("error" in await validateCoupon(code,p));const r=await attempt(base,code);assert(r.error && !r.row);
  }
  report.rejectedCouponCases=3;
  const race=await Promise.all([attempt(base,codes[4]),attempt(base,codes[4])]);
  assert.equal(race.filter(r=>r.row).length,1);assert.equal(race.filter(r=>r.error && !r.row).length,1);
  assert.equal((await prisma.coupon.findUniqueOrThrow({where:{code:codes[4]}})).usedCount,1);
  assert("error" in await validateCoupon(codes[4],p));
  const exhausted=await attempt(base,codes[4]);assert(exhausted.error && !exhausted.row);
  report.singleUseRace={accepted:1,rejected:1,usedCount:1,exhaustedRejected:true};
  const winner=race.find(r=>r.row)!.row!;
  await prisma.booking.update({where:{id:winner.id},data:{status:"cancelled"}});
  assert.equal(await activeCouponUses(prisma,codes[4]),0);
  const released=await attempt(base,codes[4]);assert(released.row);
  await prisma.booking.update({where:{id:released.row.id},data:{createdAt:new Date(Date.now()-3*60*60*1000)}});
  assert.equal(await activeCouponUses(prisma,codes[4]),0);
  const reused=await attempt(base,codes[4]);assert(reused.row);report.couponRelease={cancelled:true,expired:true};
  const tamper=await attempt(base,undefined,undefined,{price:1,depositAmount:0,discountAmount:999999});
  assert(tamper.row);assert.equal(tamper.row.price,p);assert.equal(tamper.row.depositAmount,expectedDeposit(p));report.clientPriceTamperRejected=true;
  assert.equal(depositFor(400,"location"),200);assert.equal(depositFor(999,"location"),499.5);assert.equal(depositFor(1000,"location"),200);assert.equal(depositFor(400,"reels"),80);assert.equal(depositFor(0,"location"),0);assert(depositFor(0.01,"location")>0);report.depositBoundariesPassed=true;
  const stale=await attempt(base,undefined,undefined,{expectedPrice:1,expectedDeposit:1});assert(stale.error&&!stale.row);report.stalePriceRejected=true;
  assert.equal(couponExpiryAt("2026-12-05").toISOString(),"2026-12-05T21:59:59.999Z");report.cairoExpiryPassed=true;
  report.zeroTotalRequiresNoTransfer=await prisma.booking.count({where:{customerName:marker,price:0,status:"pending_verification",depositAmount:0}})===2;assert(report.zeroTotalRequiresNoTransfer);
  report.invalidQuotePriceRejected="error" in await validateCoupon(codes[0],-1);
  console.log("STAGING PRICING QA:",JSON.stringify(report));
 } finally {
  try {
   await prisma.booking.deleteMany({where:{customerName:marker,customerEmail:{endsWith:"@example.invalid"}}});
   await prisma.coupon.deleteMany({where:{code:{in:codes}}});
   const left=await prisma.booking.count({where:{customerName:marker}})+await prisma.coupon.count({where:{code:{in:codes}}});
   console.log("STAGING PRICING QA CLEANUP:",left);
   assert.equal(left,0);
  } finally { await prisma.$disconnect(); }
 }
}
