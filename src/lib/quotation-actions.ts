"use server";
import {acceptQuoteInTransaction} from "./quotation-transitions";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { fromZonedTime } from "date-fns-tz";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { calculateQuote } from "@/lib/quotation-policy";
import {quoteWalletTerms} from "./wallet-operations";
import { revalidatePath } from "next/cache";
async function authorized(){
 const user=await getCurrentUser();
 if(!user||!(user.isOwner||user.canQuotations))throw new Error("غير مسموح");
 return user;
}
const inputSchema=z.object({
 id:z.string().uuid().optional(),template:z.enum(["customized","official"]),client:z.string().trim().min(1).max(120),project:z.string().trim().min(1).max(120),
 validUntil:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),terms:z.string().max(2000),
 lines:z.array(z.object({name:z.string().trim().min(1).max(160),quantity:z.number().int().min(1).max(1000),unitPrice:z.number().int().min(0).max(100000000)}).strict()).min(1).max(100),
 wallet:quoteWalletTerms.nullable().optional(),discount:z.number().int().nonnegative(),depositPercent:z.number().int().min(0).max(100),send:z.boolean(),
}).strict();
export async function saveQuotation(input: z.input<typeof inputSchema>){
 const user=await authorized();
 const x=inputSchema.parse(input);
 const expiresAt=fromZonedTime(x.validUntil+"T23:59:59.999","Africa/Cairo");
 if(!Number.isFinite(expiresAt.getTime())||expiresAt<=new Date())throw new Error("حدد تاريخ صلاحية مستقبلي");
 const lines=x.wallet?[{name:(x.wallet.serviceKey==="reels"?"Reels":"Podcast")+" – "+x.wallet.hours+" shooting hours · "+x.wallet.validityDays+" days validity from full payment",quantity:1,unitPrice:x.lines[0].unitPrice}]:x.lines;
 if(x.wallet&&(x.lines.length!==1||x.lines[0].quantity!==1))throw Error("الباقة المخصصة بند واحد بسعر الباقة الإجمالي");
 const totals=calculateQuote(lines,x.discount,x.depositPercent);
 if(totals.total<=0)throw new Error("قيمة العرض يجب أن تكون أكبر من صفر");
 const data={template:x.template,client:x.client,project:x.project,lines,terms:x.terms,walletServiceKey:x.wallet?.serviceKey??null,walletHours:x.wallet?.hours??null,walletValidityDays:x.wallet?.validityDays??null,expiresAt,depositPercent:x.depositPercent,...totals,status:x.send?"sent":"draft"};
 const q=await prisma.$transaction(async tx=>{
  let id=x.id;
  if(id){
   const result=await tx.quotation.updateMany({where:{id,status:"draft"},data});
   if(result.count!==1)throw new Error("العرض المرسل غير قابل للتعديل، أنشئ عرضاً جديداً");
  }else{
   id=randomUUID();
   await tx.quotation.create({data:{id,reference:"VK-"+id.toUpperCase(),token:randomBytes(32).toString("hex"),createdBy:user.id,...data}});
  }
  await tx.accountAudit.create({data:{actorId:user.id,event:x.send?"quotation.sent":x.id?"quotation.updated":"quotation.created"}});
  return tx.quotation.findUniqueOrThrow({where:{id},select:{id:true,reference:true,token:true,status:true}});
 });
 revalidatePath("/admin/quotations");
 return {id:q.id,reference:q.reference,path:q.status==="sent"?"/quote/"+q.token:null};
}
export async function cancelQuotation(id:string){
 const actor=await authorized();
 await prisma.$transaction(async tx=>{const changed=await tx.quotation.updateMany({where:{id:z.string().uuid().parse(id),status:{in:["draft","sent","viewed"]}},data:{status:"cancelled"}});if(changed.count)await tx.accountAudit.create({data:{actorId:actor.id,event:"quotation.cancelled"}})});
 revalidatePath("/admin/quotations");
}
export async function acceptQuotation(token:string){
 if(!/^[a-f0-9]{64}$/.test(token))return false;
 const accepted=await acceptQuoteInTransaction(prisma,token);
 revalidatePath("/quote/"+token);revalidatePath("/admin/quotations");
 return accepted;
}


export async function deleteDraftQuotation(id:string){
 const actor=await authorized(),key=z.string().uuid().parse(id);
 await prisma.$transaction(async tx=>{
  // Only unpublished drafts are deletable. Sent/accepted/cancelled quotes remain historical records.
  const removed=await tx.quotation.updateMany({where:{id:key,status:"draft",archivedAt:null},data:{status:"cancelled",archivedAt:new Date()}});
  if(removed.count!==1)throw Error("المسودة لم تعد قابلة للحذف");
  await tx.accountAudit.create({data:{actorId:actor.id,event:"quotation.draft_deleted"}});
 });
 revalidatePath("/admin/quotations");
}
