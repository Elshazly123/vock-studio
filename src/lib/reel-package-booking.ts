import type {Prisma} from "@prisma/client";

// The quoted package is resolved on the server. Client input cannot substitute a price,
// claim another service or book an arbitrary duration for a fixed-length session.
export async function resolveReelPackageBooking(tx:Pick<Prisma.TransactionClient,"reelCountOffer"|"pricingCategory">,v:{id:string;categoryId:string;hours:number;expectedPrice:number;expectedCount:number}):Promise<{error:string}|{price:number;category:{key:string};snapshot:{reelCount:number;reelPackageName:string}}>{
 const [offer,category]=await Promise.all([
  tx.reelCountOffer.findFirst({where:{id:v.id,active:true},select:{name:true,reelCount:true,sessionHours:true,price:true}}),
  tx.pricingCategory.findFirst({where:{id:v.categoryId,isActive:true,key:"reels"},select:{key:true}})
 ]);
 if(!offer||!category)return {error:"باقة الريلز غير متاحة"};
 if(offer.price!==v.expectedPrice||offer.reelCount!==v.expectedCount||(offer.sessionHours!==null&&offer.sessionHours!==v.hours))return {error:"تفاصيل الباقة اتغيرت. حدّث القائمة وراجع السعر والمدة"};
 return {price:offer.price,category, snapshot:{reelCount:offer.reelCount,reelPackageName:offer.name}};
}
