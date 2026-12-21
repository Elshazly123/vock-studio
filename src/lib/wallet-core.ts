import type {Prisma} from "@prisma/client";
import {day,phone,recordId,studioToday} from "./booking-rules";
import {z} from "zod";
import {fromZonedTime} from "date-fns-tz";
import {validCustomPackage,walletCodeDigest} from "./wallet-policy";
import {expiryFromDays,isProductionService,allowedProductionHours,walletServiceLabel} from "./wallet-display";
import {normalizeWalletPhone} from "./wallet-input";
import {walletPaymentInput,recordWalletSale} from "./wallet-operations";
const name=z.string().trim().min(2).max(100);
export const walletSaleInput=z.object({customerName:z.string().trim().min(2).max(150),customerPhone:z.string().transform(normalizeWalletPhone).pipe(phone),customerEmail:z.string().trim().email().max(254),
 expires:day,paymentConfirmed:z.literal(true),payment:walletPaymentInput,purchaseKey:z.string().uuid(),renewedFromId:recordId.optional(),
 expectedPrice:z.number().finite().positive().max(1000000).optional(),expectedHours:z.number().int().min(1).max(1000).optional(),
 offer:z.discriminatedUnion("kind",[
  z.object({kind:z.literal("catalog"),hours:z.number().int().min(20).max(1000)}),
  z.object({kind:z.literal("internal"),id:recordId}),
  z.object({kind:z.literal("custom"),name,hours:z.number().int(),price:z.number()})
 ])});
export async function sellWalletInTransaction(tx:Prisma.TransactionClient,input:z.infer<typeof walletSaleInput>,actorId:string){
 const v=input,expiresAt=fromZonedTime(v.expires+"T23:59:59.999","Africa/Cairo");
 if(expiresAt<=new Date())return {error:"اختار تاريخ صلاحية مستقبلي"};

  let hours:number,price:number,label:string,serviceKey="location";
  if(v.offer.kind==="catalog"){
   hours=v.offer.hours;const tier=await tx.pricingTier.findFirst({where:{hours,category:{key:"location",isActive:true}},select:{price:true}});
   if(!tier)return {error:"الباقة غير متاحة"};price=tier.price;label=hours+" ساعة";
  }else if(v.offer.kind==="internal"){
   const offer=await tx.internalHoursOffer.findFirst({where:{id:v.offer.id,active:true},select:{name:true,hours:true,price:true,serviceKey:true,validityDays:true}});
   if(!offer)return {error:"الباقة الداخلية غير متاحة"};({hours,price,serviceKey}=offer);label=offer.name;
   if(isProductionService(serviceKey)){
    if(!allowedProductionHours(hours)||!offer.validityDays)return {error:"الطلب الأكبر من 20 ساعة يحتاج عرض سعر"};
    if(v.expectedPrice!==price||v.expectedHours!==hours)return {error:"السعر أو الباقة اتغيرت، حدّث الصفحة وراجع البيانات"};
   }
   if(offer.validityDays&&v.expires!==expiryFromDays(studioToday(),offer.validityDays))return {error:"صلاحية الباقة اتغيرت، حدّث الصفحة وراجع البيانات"};
  }else{({hours,price}=v.offer);label=v.offer.name;}
  if(!validCustomPackage(hours,price))return {error:"راجع عدد الساعات والسعر"};
  if((v.expectedPrice!==undefined&&v.expectedPrice!==price)||(v.expectedHours!==undefined&&v.expectedHours!==hours))return {error:"السعر أو الباقة اتغيرت، حدّث الصفحة"};
  // Renew in the same service as a separate credit lot; never move old credit between services.
  if(v.renewedFromId){
   const previous=await tx.hoursWallet.findUnique({where:{id:v.renewedFromId},select:{customerPhone:true,customerEmail:true,serviceKey:true}});
   if(!previous||previous.customerPhone!==v.customerPhone||previous.customerEmail!==v.customerEmail||previous.serviceKey!==serviceKey)return {error:"العميل أو نوع الخدمة غير مطابق للرصيد المطلوب تجديده"};
  }
  const old=await tx.hoursWallet.findUnique({where:{id:v.purchaseKey},select:{serviceKey:true,customerName:true,customerPhone:true,customerEmail:true,totalHours:true,paidAmount:true,expiresAt:true,info:{select:{label:true,renewedFromId:true}},payments:{where:{kind:"payment"},select:{method:true,reference:true},take:1}}});
  if(old){
   const same=old.payments[0]?.method===v.payment.method&&old.payments[0]?.reference===v.payment.reference&&old.serviceKey===serviceKey&&old.customerName===v.customerName&&old.customerPhone===v.customerPhone&&old.customerEmail===v.customerEmail&&old.totalHours===hours&&old.paidAmount===price&&old.expiresAt.getTime()===expiresAt.getTime()&&old.info?.label===label&&(old.info?.renewedFromId??null)===(v.renewedFromId??null);
   return same?{ok:true,walletId:v.purchaseKey}:{error:"طلب البيع اتغير"};
  }
  await tx.hoursWallet.create({data:{id:v.purchaseKey,serviceKey,customerName:v.customerName,customerPhone:v.customerPhone,customerEmail:v.customerEmail,totalHours:hours,remainingHours:hours,paidAmount:price,expiresAt,createdBy:actorId},select:{id:true}});
  await tx.hoursWalletInfo.create({data:{walletId:v.purchaseKey,label,renewedFromId:v.renewedFromId},select:{walletId:true}});
  await tx.hoursEntry.create({data:{walletId:v.purchaseKey,kind:"purchase",hours,actorId:actorId},select:{id:true}});
  await recordWalletSale(tx,{id:v.purchaseKey,price,actorId,payment:v.payment});
  await tx.accountAudit.create({data:{actorId:actorId,event:v.renewedFromId?"wallet.renewed":"wallet.sold"},select:{id:true}});
  return {ok:true,walletId:v.purchaseKey};
}
export async function issueWalletCodeInTransaction(tx:Prisma.TransactionClient,id:string,code:string,actorId:string){
 const wallet=await tx.hoursWallet.findUnique({where:{id},select:{serviceKey:true,totalHours:true}});
 if(!wallet)throw Error("Wallet not found");
 await tx.hoursWalletInfo.upsert({where:{walletId:id},create:{walletId:id,label:walletServiceLabel(wallet.serviceKey)+" – "+wallet.totalHours+" ساعة",codeHash:walletCodeDigest(code),version:1},update:{codeHash:walletCodeDigest(code),version:{increment:1}},select:{walletId:true}});
 await tx.accountAudit.create({data:{actorId,event:"wallet.code_issued"},select:{id:true}});
 await tx.walletEvent.create({data:{walletId:id,event:"code_issued",actorId,details:{}}});
}


// Use the same credential lookup for the public login and rollback-only QA.
export async function lookupWalletAccess(tx:Pick<Prisma.TransactionClient,"hoursWalletInfo">,code:string,phone:string){
 const access=await tx.hoursWalletInfo.findUnique({where:{codeHash:walletCodeDigest(code)},select:{walletId:true,version:true,wallet:{select:{customerPhone:true}}}});
 return access&&access.wallet.customerPhone===phone?{walletId:access.walletId,version:access.version}:null;
}

