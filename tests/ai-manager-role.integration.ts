// Uses only the disposable CI database created by the release workflow; no actual model call.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {PrismaClient} from "@prisma/client";
import {formatInTimeZone} from "date-fns-tz";
import {hashPassword,signAccess} from "../src/lib/auth";
import {readManagerSnapshot} from "../src/lib/ai-manager-data";
import {reserveManagerAnalysis,generateManagerAdvice} from "../src/lib/ai-manager-model";
import {prisma} from "../src/lib/prisma";
import {dailyAnalysisLimit} from "../src/lib/ai-manager-policy";
const dbUrl="postgresql://qa:qa@127.0.0.1:5432/vock_role_qa?schema=public";
assert.equal(process.env.GITHUB_ACTIONS,"true");
assert.equal(process.env.GITHUB_REPOSITORY,"Elshazly123/vock-studio");
assert.equal(process.env.DATABASE_URL,dbUrl);
assert.equal(process.env.WHATSAPP_SEND_MODE,"off");
assert.ok(!process.env.VERCEL_ENV&&!process.env.VERCEL_OIDC_TOKEN&&!process.env.AI_GATEWAY_API_KEY&&!process.env.VOCK_PRODUCTION_DATABASE_URL);
assert.match(process.env.SESSION_SECRET??"",/^[a-f0-9]{64}$/);
const db=new PrismaClient(),origin="http://127.0.0.1:3080",path="/admin/ai-manager";
const owner={id:"qa-ai-owner",isOwner:true,canTeam:true,canBookings:true,canQuotations:true};
const manager={id:"qa-ai-manager",isOwner:false,canTeam:true,canBookings:true,canQuotations:false};
const staff={id:"qa-ai-staff",isOwner:false,canTeam:false,canBookings:true,canQuotations:true};
const reset={...owner,id:"qa-ai-reset",isOwner:false,mustChangePassword:true};
const today=new Date(formatInTimeZone(new Date(),"Africa/Cairo","yyyy-MM-dd")+"T00:00:00.000Z");
const now=new Date();
const secretName="QA_PRIVATE_CUSTOMER_NAME",phone="01012345678",email="qa-private@example.invalid";
const cookie=(id?:string)=>id?"vock_session="+signAccess("admin",id,600,0):"";
let passed=0;
function pass(message:string){console.log("PASS AI Manager: "+message);passed++}
async function get(id?:string){return fetch(origin+path,{headers:{cookie:cookie(id)},redirect:"manual",signal:AbortSignal.timeout(30000)})}
async function post(id?:string,requestOrigin=origin){return fetch(origin+path+"/analyze",{method:"POST",headers:{cookie:cookie(id),"Content-Type":"application/json",origin:requestOrigin},body:JSON.stringify({topic:"brief",locale:"ar"}),redirect:"manual",signal:AbortSignal.timeout(30000)})}
async function page(id:string){const r=await get(id);assert.equal(r.status,200);return (await r.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<!--.*?-->/g,"")}
async function forbidden(id:string|undefined,location:string){
 const r=await get(id);
 if(r.status===307||r.status===308)assert.equal(new URL(r.headers.get("location")??"",origin).pathname,location);
 else{assert.equal(r.status,200);const text=await r.text();assert.ok(text.includes("NEXT_REDIRECT")&&text.includes(location));assert.ok(!text.includes("<h1>VOCK AI Manager</h1>"))}
 assert.equal((await post(id)).status,403);
}
async function main(){
 assert.equal(await db.booking.count(),0,"Must use disposable isolated database");
 const passwordHash=await hashPassword(randomBytes(32).toString("hex"));
 await db.teamMember.createMany({data:[owner,manager,staff,reset].map(x=>({...x,name:x.id,username:x.id,passwordHash}))});
 await db.set.create({data:{id:"qa-ai-set",slug:"qa-ai-set",name:"Test",tag:"synthetic",description:"Synthetic",amenities:"[]",images:"[]"}});
 await db.pricingCategory.create({data:{id:"qa-ai-category",key:"qa-ai-category",label:"Synthetic",includes:"[]"}});
 const base={setId:"qa-ai-set",categoryId:"qa-ai-category",tierHours:2,customerName:secretName,customerPhone:phone,customerEmail:email,date:today,startTime:"10:00",price:1000,depositAmount:200};
 await db.booking.createMany({data:[
  {...base,id:"qa-ai-cash",status:"confirmed"},
  {...base,id:"qa-ai-wallet",status:"confirmed",price:900,startTime:"15:00"},
  {...base,id:"qa-ai-cancelled",status:"cancelled",price:99999,archivedAt:now},
  {...base,id:"qa-ai-review",status:"pending_verification",startTime:"20:00"}]});
 await db.hoursWallet.create({data:{id:"qa-ai-wallet-account",customerName:secretName,customerPhone:phone,customerEmail:email,totalHours:10,remainingHours:8,paidAmount:3000,expiresAt:new Date(now.getTime()+86400000),createdBy:owner.id}});
 await db.hoursEntry.create({data:{walletId:"qa-ai-wallet-account",bookingId:"qa-ai-wallet",kind:"redeem",hours:2,actorId:owner.id}});
 await db.bookingPayment.create({data:{id:"qa-ai-payment",bookingId:"qa-ai-cash",kind:"payment",amountCents:30000,actorId:owner.id,method:"cash",reason:"Synthetic"}});
 await db.studioEdit.create({data:{booking:"qa-ai-cash",editor:"Synthetic",reels:1,episodes:0,due:today.toISOString().slice(0,10),stage:"editing",version:1}});
 const before=await db.booking.count(),waBefore=await db.whatsAppControl.findUnique({where:{id:"main"}}),messages=await db.whatsAppMessage.count();
 await forbidden(undefined,"/admin/login");await forbidden(staff.id,"/admin");await forbidden(reset.id,"/admin/account");pass("anonymous, ordinary staff and password-reset accounts denied");
 const owned=await readManagerSnapshot(owner,now);
 assert.equal(owned.operations.todayConfirmed,2);assert.equal(owned.operations.monthConfirmed,2);assert.equal(owned.operations.pendingReview,1);assert.equal(owned.operations.dueEdits,1);
 assert.equal(owned.owner?.finance.monthCashBookingCents,100000);assert.equal(owned.owner?.finance.recordedNetCents,30000);assert.equal(owned.owner?.finance.outstandingCents,70000);pass("actual database aggregates exclude cancelled/archived and prepaid wallet sums");
 const scoped=await readManagerSnapshot(manager,now);assert.equal(scoped.operations.todayConfirmed,2);assert.ok(!scoped.owner&&!scoped.quotations);pass("manager snapshot omits owner & quotation aggregates");
 const ownerPage=await page(owner.id);assert.ok(ownerPage.includes("VOCK AI Manager")&&ownerPage.includes("Finance · owner only")&&ownerPage.includes("Quotation pipeline"));
 const managerPage=await page(manager.id);assert.ok(managerPage.includes("VOCK AI Manager")&&!managerPage.includes("Finance · owner only")&&!managerPage.includes("Quotation pipeline")&&!managerPage.includes("System and conversion · owner only"));
 for(const h of [ownerPage,managerPage,JSON.stringify(owned),JSON.stringify(scoped)])for(const p of [secretName,phone,email])assert.ok(!h.includes(p),"PII leaked");
 pass("real page scopes private finance and quotations and leaks no customer fields");
 assert.equal((await post(owner.id,"https://untrusted.example.invalid")).status,403);
 const off=await post(owner.id);assert.equal(off.status,503);assert.equal((await off.json()).error,"disabled");pass("cross-origin POST denied and model off in CI");
 const all=await Promise.all(Array.from({length:dailyAnalysisLimit+5},()=>reserveManagerAnalysis(now)));
 assert.equal(all.filter(Boolean).length,dailyAnalysisLimit);pass("atomic project daily quota under concurrent requests");
 let seen=false;const answer=await generateManagerAdvice(scoped,"brief","ar","synthetic",async (url,init)=>{
  assert.equal(url,"https://ai-gateway.vercel.sh/v1/chat/completions");const body=JSON.parse(String(init?.body));
  assert.equal(body.model,"openai/gpt-4.1-mini");assert.equal(body.max_tokens,600);assert.equal(body.stream,false);
  for(const p of [secretName,phone,email,"monthCashBookingCents","confirmedAutomatic"])assert.ok(!JSON.stringify(body).includes(p));
  seen=true;return new Response(JSON.stringify({choices:[{finish_reason:"stop",message:{content:"توصية اختبارية"}}]}),{status:200});
 });
 assert.ok(seen);assert.equal(answer,"توصية اختبارية");pass("mock Gateway request is bounded, fixed-target and aggregate-only");
 assert.equal(await db.booking.count(),before);assert.deepEqual(await db.whatsAppControl.findUnique({where:{id:"main"}}),waBefore);assert.equal(await db.whatsAppMessage.count(),messages);assert.equal(await db.whatsAppJob.count(),0);
 pass("no booking or WhatsApp state modified by reads or analysis");
 console.log("AI Manager role acceptance: "+passed+"/8 checks passed.");
}
main().catch(e=>{console.error(e instanceof Error?e.message:"AI Manager acceptance failed");process.exitCode=1}).finally(async()=>{await db.$disconnect();await prisma.$disconnect()});
