"use server";
import {prisma} from "./prisma";
import {getCurrentUser} from "./session";
import {day,phone,recordId,serializable} from "./booking-rules";
import {fromZonedTime} from "date-fns-tz";
import {generateWalletCode,walletCodeDigest,validCustomPackage} from "./wallet-policy";
import {z} from "zod";
async function access(sell=false){
 const u=await getCurrentUser();
 if(!u?.canBookings||(sell&&!u.canPricing))throw Error("Forbidden");
 return u;
}
const name=z.string().trim().min(2).max(100);
const custom=z.object({name,hours:z.number().int(),price:z.number()}).refine(v=>validCustomPackage(v.hours,v.price));
const purchase=z.object({customerName:z.string().trim().min(2).max(150),customerPhone:phone,customerEmail:z.string().trim().email().max(254),
 expires:day,paymentConfirmed:z.literal(true),purchaseKey:z.string().uuid(),renewedFromId:recordId.optional(),
 offer:z.discriminatedUnion("kind",[
  z.object({kind:z.literal("catalog"),hours:z.number().int().min(20).max(1000)}),
  z.object({kind:z.literal("internal"),id:recordId}),
  z.object({kind:z.literal("custom"),name,hours:z.number().int(),price:z.number()})
 ])});
export async function listWalletOffers(){
 await access(true);
 return prisma.internalHoursOffer.findMany({take:100,orderBy:[{active:"desc"},{createdAt:"desc"}],select:{id:true,name:true,hours:true,price:true,active:true}});
}
export async function saveWalletOffer(input:unknown){
 const u=await access(true);const v=custom.parse(input);
 return serializable(async tx=>{
  await tx.internalHoursOffer.create({data:v,select:{id:true}});
  await tx.accountAudit.create({data:{actorId:u.id,event:"wallet.offer_created"},select:{id:true}});
  return {ok:true};
 });
}
export async function setWalletOfferActive(id:unknown,active:unknown){
 const u=await access(true);const key=recordId.parse(id),value=z.boolean().parse(active);
 return serializable(async tx=>{
  await tx.internalHoursOffer.update({where:{id:key},data:{active:value},select:{id:true}});
  await tx.accountAudit.create({data:{actorId:u.id,event:"wallet.offer_updated"},select:{id:true}});
  return {ok:true};
 });
}
export async function listWalletAccounts(input:unknown){
 await access();const v=z.object({search:z.string().trim().max(100),offset:z.number().int().min(0).max(100000),expiring:z.boolean()}).parse(input);
 const now=new Date();
 const rows=await prisma.hoursWallet.findMany({where:{...(v.search?{OR:[{customerName:{contains:v.search,mode:"insensitive"}},{customerPhone:{contains:v.search}}]}:{}),
 ...(v.expiring?{remainingHours:{gt:0},expiresAt:{gt:now,lte:new Date(now.getTime()+7*86400000)}}:{})},
 orderBy:[{createdAt:"desc"},{id:"desc"}],skip:v.offset,take:31,select:{id:true,customerName:true,customerPhone:true,customerEmail:true,totalHours:true,remainingHours:true,paidAmount:true,expiresAt:true,createdAt:true,
 info:{select:{label:true,renewedFromId:true,version:true}},
 entries:{orderBy:{createdAt:"desc"},take:10,select:{id:true,kind:true,hours:true,bookingId:true,createdAt:true}}}});
 return {more:rows.length>30,rows:rows.slice(0,30).map(w=>({...w,expiresAt:w.expiresAt.toISOString(),createdAt:w.createdAt.toISOString(),entries:w.entries.map(e=>({...e,createdAt:e.createdAt.toISOString()}))}))};
}
export async function sellWallet(input:unknown):Promise<{ok?:boolean;error?:string;walletId?:string}>{
 const u=await access(true),v=purchase.parse(input),expiresAt=fromZonedTime(v.expires+"T23:59:59.999","Africa/Cairo");
 if(expiresAt<=new Date())return {error:"اختار تاريخ صلاحية مستقبلي"};
 return serializable(async tx=>{
  // Renew as a separate paid credit lot; preserve the old balance and expiry.
  if(v.renewedFromId){
   const previous=await tx.hoursWallet.findUnique({where:{id:v.renewedFromId},select:{customerPhone:true,customerEmail:true}});
   if(!previous||previous.customerPhone!==v.customerPhone||previous.customerEmail!==v.customerEmail)return {error:"العميل غير مطابق للرصيد المطلوب تجديده"};
  }
  let hours:number,price:number,label:string;
  if(v.offer.kind==="catalog"){
   hours=v.offer.hours;const tier=await tx.pricingTier.findFirst({where:{hours,category:{key:"location",isActive:true}},select:{price:true}});
   if(!tier)return {error:"الباقة غير متاحة"};price=tier.price;label=hours+" ساعة";
  }else if(v.offer.kind==="internal"){
   const offer=await tx.internalHoursOffer.findFirst({where:{id:v.offer.id,active:true},select:{name:true,hours:true,price:true}});
   if(!offer)return {error:"الباقة الداخلية غير متاحة"};({hours,price}=offer);label=offer.name;
  }else{({hours,price}=v.offer);label=v.offer.name;}
  if(!validCustomPackage(hours,price))return {error:"راجع عدد الساعات والسعر"};
  const old=await tx.hoursWallet.findUnique({where:{id:v.purchaseKey},select:{customerName:true,customerPhone:true,customerEmail:true,totalHours:true,paidAmount:true,expiresAt:true,info:{select:{label:true,renewedFromId:true}}}});
  if(old){
   const same=old.customerName===v.customerName&&old.customerPhone===v.customerPhone&&old.customerEmail===v.customerEmail&&old.totalHours===hours&&old.paidAmount===price&&old.expiresAt.getTime()===expiresAt.getTime()&&old.info?.label===label&&(old.info?.renewedFromId??null)===(v.renewedFromId??null);
   return same?{ok:true,walletId:v.purchaseKey}:{error:"طلب البيع اتغير"};
  }
  await tx.hoursWallet.create({data:{id:v.purchaseKey,customerName:v.customerName,customerPhone:v.customerPhone,customerEmail:v.customerEmail,totalHours:hours,remainingHours:hours,paidAmount:price,expiresAt,createdBy:u.id},select:{id:true}});
  await tx.hoursWalletInfo.create({data:{walletId:v.purchaseKey,label,renewedFromId:v.renewedFromId},select:{walletId:true}});
  await tx.hoursEntry.create({data:{walletId:v.purchaseKey,kind:"purchase",hours,actorId:u.id},select:{id:true}});
  await tx.accountAudit.create({data:{actorId:u.id,event:v.renewedFromId?"wallet.renewed":"wallet.sold"},select:{id:true}});
  return {ok:true,walletId:v.purchaseKey};
 });
}
export async function issueWalletCode(input:unknown){
 const u=await access(),id=recordId.parse(input),code=generateWalletCode(),hash=walletCodeDigest(code);
 return serializable(async tx=>{
  const wallet=await tx.hoursWallet.findUnique({where:{id},select:{totalHours:true}});
  if(!wallet)throw Error("Wallet not found");
  await tx.hoursWalletInfo.upsert({where:{walletId:id},create:{walletId:id,label:wallet.totalHours+" ساعة",codeHash:hash,version:1},update:{codeHash:hash,version:{increment:1}},select:{walletId:true}});
  await tx.accountAudit.create({data:{actorId:u.id,event:"wallet.code_issued"},select:{id:true}});
  return {code};
 });
}
