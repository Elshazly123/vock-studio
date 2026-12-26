import type {Prisma} from "@prisma/client";
import {isHoursPackage} from "./types";

export type ContactPackage={
 id:string;serviceKey:string;unit:"hours"|"reels";quantity:number;price:number;name:string;validityDays:number|null;sessionHours:number|null;
};
export async function readContactPackages(db:Pick<Prisma.TransactionClient,"internalHoursOffer"|"reelCountOffer"|"pricingTier">):Promise<ContactPackage[]>{
 const [hourOffers,reelOffers,legacy]=await Promise.all([
  db.internalHoursOffer.findMany({where:{active:true,archivedAt:null,serviceKey:{in:["location","reels","podcast"]}},select:{id:true,serviceKey:true,name:true,hours:true,price:true,validityDays:true},orderBy:[{hours:"asc"},{id:"asc"}]}),
  db.reelCountOffer.findMany({where:{active:true,archivedAt:null},select:{id:true,name:true,reelCount:true,price:true,sessionHours:true},orderBy:[{reelCount:"asc"},{id:"asc"}]}),
  db.pricingTier.findMany({where:{category:{key:"location",isActive:true},hours:{gte:20}},select:{id:true,hours:true,price:true},orderBy:{hours:"asc"}})
 ]);
 return [
  ...legacy.filter(o=>isHoursPackage("location",o.hours)).map(o=>({id:"tier:"+o.id,serviceKey:"location",unit:"hours" as const,quantity:o.hours,price:o.price,name:"",validityDays:null,sessionHours:null})),
  ...hourOffers.map(o=>({id:"hours:"+o.id,serviceKey:o.serviceKey,unit:"hours" as const,quantity:o.hours,price:o.price,name:o.name,validityDays:o.validityDays,sessionHours:null})),
  ...reelOffers.map(o=>({id:"reels:"+o.id,serviceKey:"reels",unit:"reels" as const,quantity:o.reelCount,price:o.price,name:o.name,validityDays:null,sessionHours:o.sessionHours}))
 ];
}
