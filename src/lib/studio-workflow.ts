"use server";
import {recordIncident} from "./incidents";
import {prisma} from "./prisma";
import {getCurrentUser} from "./session";
import {z} from "zod";
import {recordId,day,phone,time,serializable,bookingConflict,isCapacityConflict,isFutureBookingSlot,studioToday} from "./booking-rules";
import {currentCancellationHours} from "./cancellation-policy";
import {isHoursPackage} from "./types";
import {revalidatePath} from "next/cache";
async function staff(section:"canBookings"|"canPortfolio"|"canSettings"){
 const u=await getCurrentUser();
 if(!u||(!u.isOwner&&!u[section]))throw Error("Forbidden");
 return u;
}
import {short,version,lead,job,quoteConversion,saveLeadInTransaction,saveJobInTransaction,convertQuoteInTransaction} from "./studio-workflow-core";
export async function saveLead(input:unknown){
 const u=await staff("canBookings");await serializable(async tx=>{await saveLeadInTransaction(tx,lead.parse(input));await tx.accountAudit.create({data:{event:"crm.client_updated",actorId:u.id}})});
}
export async function saveJob(input:unknown){
 const u=await staff("canBookings");const {version,...v}=job.parse(input);
 if(v.reels+v.episodes<1)throw Error("Empty job");
 await serializable(tx=>saveJobInTransaction(tx,{...v,version},u.id));
}
export async function clients(search:string,skip:number){
 await staff("canBookings");const q=short.parse(search);version.max(1000000).parse(skip);
 const grouped=await prisma.booking.groupBy({by:["customerPhone"],where:q?{OR:[{customerPhone:{contains:q}},{customerName:{contains:q,mode:"insensitive"}}]}:{},orderBy:[{_max:{date:"desc"}},{customerPhone:"asc"}],_max:{date:true},skip,take:31});
 const phones=grouped.slice(0,30).map(b=>b.customerPhone);
 const [rows,leads,wallets,history]=await Promise.all([
  prisma.booking.findMany({where:{customerPhone:{in:phones}},orderBy:{date:"desc"},select:{id:true,customerName:true,customerPhone:true,status:true,date:true,category:{select:{label:true}},price:true,tierHours:true,financialEntries:{select:{kind:true,amountCents:true}}}}),
  prisma.studioLead.findMany({where:{phone:{in:phones}}}),
  prisma.hoursWallet.groupBy({by:["customerPhone"],where:{customerPhone:{in:phones},expiresAt:{gt:new Date()}},_sum:{remainingHours:true}}),
  prisma.studioLead.findMany({where:{follow:{gt:"",lte:studioToday()}},orderBy:{follow:"asc"},take:50})
 ]);
 const jobs=await prisma.studioEdit.findMany({where:{booking:{in:rows.map(b=>b.id)}}});
 return {more:grouped.length>30,history,items:phones.map(p=>{
  const sessions=rows.filter(b=>b.customerPhone===p),confirmed=sessions.filter(b=>b.status==="confirmed");
  const due=confirmed.reduce((a,b)=>a+Math.max(0,Math.round(b.price*100)-b.financialEntries.reduce((n,f)=>n+(f.kind==="payment"?1:-1)*f.amountCents,0)),0)/100;
  return {phone:p,name:sessions[0]?.customerName,lead:leads.find(l=>l.phone===p),hours:wallets.find(w=>w.customerPhone===p)?._sum.remainingHours??0,due,total:confirmed.reduce((a,b)=>a+b.price,0),sessions:confirmed.map(b=>({id:b.id,date:b.date.toISOString().slice(0,10),service:b.category.label,job:jobs.find(j=>j.booking===b.id)}))};
 })};
}
export async function jobsBoard(){
 await staff("canBookings");
 const rows=await prisma.studioEdit.findMany({orderBy:[{due:"asc"},{booking:"asc"}]});
 const bookings=await prisma.booking.findMany({where:{id:{in:rows.map(r=>r.booking)}},select:{id:true,customerPhone:true,customerName:true,status:true}});
 return rows.map(r=>({...r,client:bookings.find(b=>b.id===r.booking)}));
}
export async function mediaBoard(){
 await staff("canPortfolio");
 const [projects,sets,links]=await Promise.all([prisma.portfolioProject.findMany({select:{id:true,titleEn:true,titleAr:true}}),prisma.set.findMany({where:{isActive:true},select:{id:true,name:true}}),prisma.studioLink.findMany()]);
 return {projects,sets,links};
}
export async function linkWork(project:string,location:string){
 const u=await staff("canPortfolio");recordId.parse(project);
 if(location)recordId.parse(location);
 await serializable(async tx=>{if(location)await tx.studioLink.upsert({where:{project},create:{project,location},update:{location}});else await tx.studioLink.deleteMany({where:{project}});await tx.accountAudit.create({data:{actorId:u.id,event:"website.project_linked"}})});
 revalidatePath("/sets/[slug]","page");revalidatePath("/portfolio/[slug]","page");
}
export async function showcase(){await staff("canSettings");return prisma.studioShowcase.findMany({orderBy:{key:"asc"}})}
export async function publishStory(input:unknown){
 const u=await staff("canSettings");const v=z.object({key:recordId,title:short.min(1),body:z.string().trim().min(1).max(500),kind:z.enum(["review","client","bts"]),published:z.boolean()}).parse(input);
 await serializable(async tx=>{await tx.studioShowcase.upsert({where:{key:v.key},create:v,update:v});await tx.accountAudit.create({data:{actorId:u.id,event:"website.showcase_updated"}})});revalidatePath("/");
}
export async function convertQuote(input:unknown){
 const u=await staff("canBookings");if(!u.isOwner&&!u.canQuotations)throw Error("Forbidden");
 const p=quoteConversion.safeParse(input);
 if(!p.success)return "راجع التاريخ والمدة ورقم العميل";
 const v=p.data;
 try{return await serializable(tx=>convertQuoteInTransaction(tx,v,u.id))}catch(error){if(isCapacityConflict(error))return "الميعاد لم يعد متاحًا";await recordIncident("quote.convert",error);return "تعذر إنشاء الطلب. راجع الحجوزات قبل إعادة المحاولة"}
}
