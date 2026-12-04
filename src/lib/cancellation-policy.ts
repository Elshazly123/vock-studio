import type {Prisma} from "@prisma/client";
import {z} from "zod";
export const cancellationHoursSchema=z.number().int().min(0).max(168);
export async function currentCancellationHours(tx:Prisma.TransactionClient){
 const row=await tx.depositPolicy.findUniqueOrThrow({where:{id:"main"},select:{cancellationHours:true}});
 return cancellationHoursSchema.parse(row.cancellationHours);
}
export function matchesCancellationQuote(expected:number|undefined,current:number){return (expected??24)===current;}
export function withinCancellationPolicy(start:Date,now:Date,cutoff:number){return start.getTime()>now.getTime()&&start.getTime()-now.getTime()>=cutoff*3600000;}

/** New bookings require an explicit quote; legacy retries can still use the original 24-hour snapshot. */
export function matchesNewCancellationQuote(expected:number|undefined,current:number){return expected!==undefined&&cancellationHoursSchema.safeParse(expected).success&&expected===current;}
