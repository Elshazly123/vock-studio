import type {Prisma} from "@prisma/client";
import {randomUUID} from "node:crypto";
import {prisma} from "./prisma";
import {serializable} from "./booking-rules";
import {teamSelect} from "./auth";
import {whatsappConfig} from "./whatsapp-config";
import {dispatchWhatsApp} from "./whatsapp-dispatch";
import {resolveDraft} from "./whatsapp-draft";
import {templates} from "./whatsapp-policy";
import {WA_CONTROL_ID,boundConsent,controlAllows,jobIsFresh,jobLeaseMs,canRecoverLease} from "./whatsapp-manager-policy";
import {recordIncident} from "./incidents";

// Runs in the same transaction as a *new* confirmed transition. No network or provider call.
export async function enqueueConfirmation(tx:Prisma.TransactionClient,bookingId:string,actorId:string){
 const c=whatsappConfig();
 if(c.mode!=="live"||!c.automatic)return "disabled";
 const control=await tx.whatsAppControl.findUnique({where:{id:WA_CONTROL_ID}});
 if(!controlAllows(control,true,false))return "disabled";
 const b=await tx.booking.findUnique({where:{id:bookingId},select:{status:true,archivedAt:true,customerPhone:true,whatsappConsentAt:true,whatsappConsentSource:true,whatsappConsentPhone:true}});
 if(!b||b.status!=="confirmed"||b.archivedAt)return "disabled";
 const recipient=boundConsent(b);
 const reason=!recipient?"no_consent":await tx.whatsAppOptOut.findUnique({where:{phone:recipient}})?"optout":null;
 const row=await tx.whatsAppJob.upsert({where:{bookingId},create:{bookingId,actorId,recipient,state:reason?"skipped":"queued",reason},update:{},select:{state:true}});
 return row.state;
}

const finalState=(status:string)=>["accepted","sent","delivered","read"].includes(status)?"submitted":"review";
export async function processConfirmationJob(bookingId:string){
 const c=whatsappConfig();
 if(c.mode!=="live"||!c.automatic)return "disabled";
 const leaseId=randomUUID();
 try{
  const claimed=await serializable(async tx=>{
   const control=await tx.whatsAppControl.findUnique({where:{id:WA_CONTROL_ID}});
   if(!controlAllows(control,true,false))return null;
   const job=await tx.whatsAppJob.findUnique({where:{bookingId}});
   if(!job||!["queued","processing"].includes(job.state))return null;
   if(job.state==="processing"&&!canRecoverLease(job.state,job.updatedAt,false))return null;
   const ledger=await tx.whatsAppMessage.findFirst({where:{kind:"booking_confirmed",sourceId:bookingId},orderBy:{createdAt:"desc"},select:{status:true}});
   if(ledger){
    // A reserved/unknown provider request must never be repeated, even after a crash.
    await tx.whatsAppJob.updateMany({where:{bookingId,state:job.state,updatedAt:job.updatedAt},data:{state:finalState(ledger.status),reason:finalState(ledger.status)==="review"?"review":null,leaseId:null}});
    return null;
   }
   if(!jobIsFresh(job.createdAt)){
    await tx.whatsAppJob.updateMany({where:{bookingId,state:job.state,updatedAt:job.updatedAt},data:{state:"skipped",reason:"expired",leaseId:null}});
    return null;
   }
   const locked=await tx.whatsAppJob.updateMany({where:{bookingId,state:job.state,updatedAt:job.updatedAt},data:{state:"processing",reason:null,leaseId}});
   return locked.count===1?job:null;
  });
  if(!claimed)return "nothing";
  const finish=async(state:string,reason:string|null)=>{await prisma.whatsAppJob.updateMany({where:{bookingId,state:"processing",leaseId},data:{state,reason,leaseId:null}});return state;};
  const [actor,b]=await Promise.all([
   prisma.teamMember.findUnique({where:{id:claimed.actorId},select:teamSelect}),
   prisma.booking.findUnique({where:{id:bookingId},select:{status:true,archivedAt:true,customerPhone:true,whatsappConsentAt:true,whatsappConsentSource:true,whatsappConsentPhone:true}})
  ]);
  if(!actor||!(actor.isOwner||actor.canBookings))return finish("skipped","actor");
  if(!b||b.status!=="confirmed"||b.archivedAt||!claimed.recipient||boundConsent(b)!==claimed.recipient)return finish("skipped","not_current");
  const d=await resolveDraft(actor,"booking_confirmed",bookingId);
  if(!d||d.recipient!==claimed.recipient)return finish("skipped","unavailable");
  const result=await dispatchWhatsApp(c,{actorId:actor.id,kind:d.kind,id:d.id,phone:d.recipient,template:templates.booking_confirmed.name,params:d.params,lang:"ar",scope:"",expectedBody:templates.booking_confirmed.body,consentSource:b.whatsappConsentSource!,purpose:"automatic",jobLease:leaseId,bookingRevision:d.revision});
  if(result.ok)return finish("submitted",null);
  if(["not_current","no_consent","optout"].includes(result.reason??""))return finish("skipped",result.reason!);
  // Explicit review for all provider/ambiguous results. Recovery may only re-queue
  // a fresh job if no ledger reservation exists, after owner review.
  return finish("review",result.reason??"review");
 }catch(error){
  await recordIncident("whatsapp.confirmation",error);
  // Do not release a potentially in-flight lease. The recovery path checks the ledger.
  return "review";
 }
}
export async function drainConfirmationQueue(limit=3){
 const c=whatsappConfig();
 if(c.mode!=="live"||!c.automatic)return 0;
 try{
  const control=await prisma.whatsAppControl.findUnique({where:{id:WA_CONTROL_ID}});
  if(!controlAllows(control,true,false))return 0;
  const jobs=await prisma.whatsAppJob.findMany({where:{OR:[{state:"queued"},{state:"processing",updatedAt:{lt:new Date(Date.now()-jobLeaseMs)}}]},orderBy:{createdAt:"asc"},take:Math.min(3,Math.max(1,Math.trunc(limit))),select:{bookingId:true}});
  for(const job of jobs)await processConfirmationJob(job.bookingId);
  return jobs.length;
 }catch(error){await recordIncident("whatsapp.confirmation",error);return 0;}
}
