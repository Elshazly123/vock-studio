"use server";
import {z} from "zod";
import {getCurrentUser} from "./session";
import {prisma} from "./prisma";
import {recordId,serializable} from "./booking-rules";
import {revalidatePath} from "next/cache";
import {validCustomPackage} from "./wallet-policy";

async function access(manage=true){
 const u=await getCurrentUser();
 if(!u?.canBookings||(manage&&!u.isOwner&&!u.canPricing))throw Error("Forbidden");
 return u;
}
const input=z.object({id:recordId.optional(),name:z.string().trim().min(2).max(100),reelCount:z.number().int().min(1).max(1000),sessionHours:z.number().int().min(1).max(24).nullable(),price:z.number().finite(),active:z.boolean()}).refine(v=>validCustomPackage(v.reelCount,v.price));
export async function listReelCountOffers(){
 const u=await access(false);
 return prisma.reelCountOffer.findMany({where:{archivedAt:null,...(u.isOwner||u.canPricing?{}:{active:true})},orderBy:[{active:"desc"},{reelCount:"asc"},{id:"asc"}],select:{id:true,name:true,reelCount:true,sessionHours:true,price:true,active:true}});
}
export async function saveReelCountOffer(value:unknown){
 const u=await access(),{id,...data}=input.parse(value);
 await serializable(async tx=>{
  if(id)await tx.reelCountOffer.update({where:{id,archivedAt:null},data,select:{id:true}});
  else await tx.reelCountOffer.create({data,select:{id:true}});
  await tx.accountAudit.create({data:{actorId:u.id,event:id?"wallet.offer_updated":"wallet.offer_created"},select:{id:true}});
 });
 revalidatePath("/pricing");return {ok:true};
}
export async function setReelCountOfferActive(id:unknown,active:unknown){
 const u=await access(),key=recordId.parse(id),value=z.boolean().parse(active);
 await serializable(async tx=>{
  await tx.reelCountOffer.update({where:{id:key,archivedAt:null},data:{active:value},select:{id:true}});
  await tx.accountAudit.create({data:{actorId:u.id,event:"wallet.offer_updated"},select:{id:true}});
 });
 revalidatePath("/pricing");return {ok:true};
}

export async function deleteReelCountOffer(id:unknown){
 const u=await access(),key=recordId.parse(id);
 // Bookings store name/count/price snapshots, not a foreign key to the catalog.
 await serializable(async tx=>{
  const result=await tx.reelCountOffer.updateMany({where:{id:key,archivedAt:null},data:{active:false,archivedAt:new Date()}});
  if(result.count)await tx.accountAudit.create({data:{actorId:u.id,event:"wallet.reel_offer_deleted"}});
 });
 revalidatePath("/pricing");revalidatePath("/");return {ok:true};
}
