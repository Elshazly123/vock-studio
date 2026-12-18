import type {Prisma} from "@prisma/client";
export async function acceptQuoteInTransaction(tx:Prisma.TransactionClient,token:string,now=new Date()){
 if(!/^[a-f0-9]{64}$/.test(token))return false;
 const result=await tx.quotation.updateMany({where:{token,status:{in:["sent","viewed"]},expiresAt:{gt:now}},data:{status:"accepted",acceptedAt:now}});
 return result.count===1;
}
