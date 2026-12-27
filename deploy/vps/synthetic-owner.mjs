import {PrismaClient} from "@prisma/client";
import bcrypt from "bcryptjs";
import {validateRehearsal} from "./preflight.mjs";
validateRehearsal(process.env);
let password="";
for await(const chunk of process.stdin){password+=chunk;if(password.length>65)throw Error("Invalid synthetic password");}
password=password.trim();
if(!/^[a-f0-9]{64}$/.test(password))throw Error("Invalid synthetic password");
const db=new PrismaClient();
try{
 if(await db.teamMember.count()!==0)throw Error("Refusing to change existing accounts");
 await db.teamMember.create({data:{id:"qa-owner",name:"Rehearsal owner",username:"qa-owner",passwordHash:await bcrypt.hash(password,10),isOwner:true,canBookings:true,canSets:true,canPricing:true,canTeam:true,canSettings:true,canPortfolio:true}});
 await db.teamMember.create({data:{id:"qa-staff",name:"Rehearsal staff",username:"qa-staff",passwordHash:await bcrypt.hash(password,10),isOwner:false,canBookings:true,canSettings:true}});
 // Isolated rehearsal only: realistic aggregate fixtures without customer data.
 const [identity]=await db.$queryRaw`SELECT current_database() AS db,current_user AS role`;
 if(identity.db!=="vock_vps_rehearsal"||identity.role!=="vock_rehearsal_runtime"||await db.booking.count())throw Error("Manager fixtures require empty rehearsal");
 const now=new Date(),day=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
 const today=new Date(day+"T00:00:00.000Z"),past=new Date(today.getTime()-86400000),future=new Date(today.getTime()+86400000);
 const common={setId:"qa-set-a",categoryId:"qa-location",tierHours:1,customerName:"Synthetic manager fixture",customerPhone:"01100000001",customerEmail:"manager-fixture@example.invalid",depositAmount:200};
 await db.$transaction(async tx=>{
  await tx.booking.create({data:{...common,id:"qa-manager-past",date:past,startTime:"10:00",price:400,status:"confirmed"}});
  await tx.booking.create({data:{...common,id:"qa-manager-wallet-session",date:past,startTime:"12:00",price:400,status:"confirmed"}});
  await tx.booking.create({data:{...common,id:"qa-manager-cancelled",date:past,startTime:"14:00",price:900,status:"cancelled",archivedAt:now}});
  await tx.booking.create({data:{...common,id:"qa-manager-review",date:future,startTime:"10:00",price:400,status:"pending_verification"}});
  await tx.bookingPayment.createMany({data:[
   {id:"qa-manager-pay1",bookingId:"qa-manager-past",kind:"payment",amountCents:10000,actorId:"qa-owner",method:"cash",reason:"Synthetic QA only",createdAt:now},
   {id:"qa-manager-pay2",bookingId:"qa-manager-cancelled",kind:"payment",amountCents:5000,actorId:"qa-owner",method:"cash",reason:"Synthetic QA only",createdAt:now},
   {id:"qa-manager-refund",bookingId:"qa-manager-cancelled",kind:"refund",amountCents:2500,actorId:"qa-owner",method:"cash",reason:"Synthetic QA only",createdAt:now}
  ]});
  await tx.hoursWallet.create({data:{id:"qa-manager-wallet",serviceKey:"location",customerName:common.customerName,customerPhone:common.customerPhone,customerEmail:common.customerEmail,totalHours:10,remainingHours:9,paidAmount:600,expiresAt:new Date(now.getTime()+30*86400000),createdBy:"qa-owner"}});
  await tx.hoursEntry.create({data:{id:"qa-manager-redeem",walletId:"qa-manager-wallet",bookingId:"qa-manager-wallet-session",kind:"redeem",hours:1,actorId:"qa-owner"}});
  await tx.walletPayment.createMany({data:[
   {id:"qa-manager-wallet-pay",walletId:"qa-manager-wallet",kind:"payment",amountCents:60000,method:"cash",actorId:"qa-owner",reason:"Synthetic QA only",createdAt:now},
   {id:"qa-manager-wallet-refund",walletId:"qa-manager-wallet",kind:"refund",amountCents:5000,method:"cash",actorId:"qa-owner",reason:"Synthetic QA only",createdAt:now}
  ]});
  await tx.studioLead.create({data:{phone:common.customerPhone,owner:"",source:"Synthetic QA",follow:past.toISOString().slice(0,10),note:"QA only",version:1}});
  await tx.studioEdit.create({data:{booking:"qa-manager-past",editor:"",reels:1,episodes:0,due:past.toISOString().slice(0,10),stage:"editing",version:1}});
  await tx.quotation.create({data:{id:"qa-manager-quote",reference:"QA-MANAGER-ONLY",token:"0".repeat(64),template:"official",client:"Synthetic quote fixture",project:"QA only",lines:[{name:"Synthetic",quantity:1,unitPrice:40000}],terms:"QA only",subtotal:40000,discount:0,total:40000,depositPercent:50,deposit:20000,balance:20000,status:"sent",createdBy:"qa-owner",expiresAt:new Date(now.getTime()+86400000)}});
  await tx.studioIncident.create({data:{hour:new Date(Math.floor(now.getTime()/3600000)*3600000),operation:"qa.manager",code:"synthetic",hits:3,lastSeen:now}});
 });
 console.log("Synthetic QA owner, staff and studio-manager aggregate fixtures created.");
}catch{console.error("Synthetic owner setup failed.");process.exitCode=1;}
finally{await db.$disconnect();}
