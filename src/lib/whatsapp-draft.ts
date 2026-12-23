import type {SessionPayload} from "./auth";
import {prisma} from "./prisma";
import {type MessageKind,isKind,templates,egyptPhone,cleanParam,messageBody,confirmationAmounts} from "./whatsapp-policy";
import {paymentTotals} from "./booking-finance";
import {isFutureBookingSlot} from "./booking-rules";
export function canMessage(user:SessionPayload,kind?:MessageKind){return user.isOwner||(!kind?(user.canBookings||user.canQuotations):kind==="quotation"?user.canQuotations:user.canBookings);}
export type Draft={kind:MessageKind;id:string;recipient:string;name:string;params:string[];body:string;label:string;revision:string};
export async function resolveDraft(user:SessionPayload,kind:unknown,id:unknown):Promise<Draft|null>{
 if(!isKind(kind)||!canMessage(user,kind)||typeof id!=="string"||!/^[a-zA-Z0-9_-]{1,80}$/.test(id))return null;
 let recipient="",name="",params:string[]=[],revision="";
 if(kind==="quotation"){
  const q=await prisma.quotation.findUnique({where:{id},select:{client:true,reference:true,token:true,status:true,expiresAt:true,updatedAt:true}});
  if(!q||!["sent","viewed","accepted"].includes(q.status)||q.expiresAt<=new Date()||!/^[A-Za-z0-9_-]+$/.test(q.token))return null;
  name=q.client;params=[q.client,q.reference,q.token];revision=q.updatedAt.toISOString();
 }else if(kind==="wallet_balance"){
  const w=await prisma.hoursWallet.findUnique({where:{id},select:{customerName:true,customerPhone:true,remainingHours:true,expiresAt:true}});
  if(!w)return null;
  name=w.customerName;recipient=egyptPhone(w.customerPhone)??"";params=[name,String(w.remainingHours),w.expiresAt.toISOString().slice(0,10)];revision=params.join("|");
 }else{
  const b=await prisma.booking.findUnique({where:{id},select:{customerName:true,customerPhone:true,date:true,startTime:true,tierHours:true,status:true,archivedAt:true,updatedAt:true,price:true,depositAmount:true,reelCount:true,reelPackageName:true,set:{select:{name:true}},category:{select:{label:true}}}});
  if(!b||b.archivedAt)return null;
  if(kind==="booking_cancelled"?b.status!=="cancelled":b.status!=="confirmed")return null;
  name=b.customerName;recipient=egyptPhone(b.customerPhone)??"";const date=b.date.toISOString().slice(0,10);revision=b.updatedAt.toISOString();
  if(kind==="booking_reminder"&&!isFutureBookingSlot(date,b.startTime))return null;
  params=[name,date,b.startTime,...(kind==="booking_cancelled"?[]:[String(b.tierHours)])];
  if(kind==="booking_confirmed"){
   const totals=await paymentTotals(prisma,id);
   params=[id,name,b.reelCount?b.category.label+" — "+b.reelCount+" ريلز":b.category.label,b.set.name,date,b.startTime,String(b.tierHours)+" ساعة",...confirmationAmounts(b.price,b.depositAmount,totals.net)];
  }
  if(kind==="editing_update"){
   const edit=await prisma.studioEdit.findUnique({where:{booking:id}});
   const stage:Record<string,string>={received:"استلام الملفات",editing:"جارٍ المونتاج",review:"مراجعة العميل",changes:"التعديلات",delivered:"تم التسليم"};
   if(!edit||!stage[edit.stage])return null;
   params=[name,stage[edit.stage],edit.due||"سيتم تأكيد الموعد"];revision=String(edit.version);
  }
 }
 if(kind!=="quotation"&&!recipient)return null;
 params=params.map(cleanParam);if(params.some(x=>!x))return null;
 return {kind,id,recipient,name,params,body:messageBody(kind,params),label:templates[kind].label,revision};
}
