import {randomBytes,randomUUID} from "node:crypto";
import type {Prisma,Quotation} from "@prisma/client";
import type {QuoteLine} from "./quotation-policy";
export type QuoteData=Pick<Quotation,"template"|"client"|"project"|"terms"|"walletServiceKey"|"walletHours"|"walletValidityDays"|"expiresAt"|"depositPercent"|"subtotal"|"discount"|"total"|"deposit"|"balance"|"status">&{lines:(QuoteLine&{name:string})[]};
export function sameQuoteSnapshot(q:Quotation,data:QuoteData){
 const {lines,expiresAt,status,...fields}=data;
 if(q.archivedAt||q.expiresAt.getTime()!==expiresAt.getTime()||!(status==="sent"?["sent","viewed","accepted"].includes(q.status):q.status==="draft"))return false;
 if(!Object.entries(fields).every(([k,v])=>q[k as keyof Quotation]===v))return false;
 return Array.isArray(q.lines)&&q.lines.length===lines.length&&q.lines.every((line,i)=>typeof line==="object"&&line!==null&&!Array.isArray(line)&&line.name===lines[i].name&&line.quantity===lines[i].quantity&&line.unitPrice===lines[i].unitPrice);
}
export async function saveQuotationInTransaction(tx:Prisma.TransactionClient,data:QuoteData,actorId:string,id?:string,createKey?:string){
 const key=id??createKey??randomUUID();
 let changed=0;
 if(id){
  changed=(await tx.quotation.updateMany({where:{id:key,status:"draft",archivedAt:null},data})).count;
 }else{
  changed=(await tx.quotation.createMany({data:[{id:key,reference:"VK-"+key.toUpperCase(),token:randomBytes(32).toString("hex"),createdBy:actorId,...data}],skipDuplicates:true})).count;
 }
 const q=await tx.quotation.findUnique({where:{id:key}});
 if(!q||(!changed&&((!id&&q.createdBy!==actorId)||!sameQuoteSnapshot(q,data))))throw Error("تعذر حفظ العرض، راجع العروض المحفوظة قبل إعادة المحاولة");
 if(changed)await tx.accountAudit.create({data:{actorId,event:data.status==="sent"?"quotation.sent":id?"quotation.updated":"quotation.created"}});
 return {id:q.id,reference:q.reference,token:q.token,status:q.status};
}
