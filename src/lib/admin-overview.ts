"use server";
import {getCurrentUser} from "./session";
import {prisma} from "./prisma";
import {studioToday,dateRange} from "./booking-rules";
import {recordIncident} from "./incidents";

// Same booking permission as the calendar and client list. No new privileges.
export async function loadAdminOverview(){
 const user=await getCurrentUser();
 if(!user?.canBookings)throw Error("Forbidden");
 const day=studioToday();
 const gte=dateRange(day).gte,lt=new Date(gte.getTime()+86400000);
 const monthStart=dateRange(day.slice(0,7)+"-01").gte;
 const monthEnd=new Date(Date.UTC(+day.slice(0,4),+day.slice(5,7),1));
 const month={gte:monthStart,lt:monthEnd};
 try{
  const [todayRows,todayCount,pendingReview,pendingDeposit,monthBooked,ledger,followups,edits,monthDays]=await Promise.all([
   prisma.booking.findMany({where:{date:{gte,lt},status:{not:"cancelled"}},orderBy:[{startTime:"asc"},{id:"asc"}],take:30,select:{id:true,startTime:true,tierHours:true,status:true,customerName:true,set:{select:{name:true}},category:{select:{label:true}}}}),
   prisma.booking.count({where:{date:{gte,lt},status:"confirmed"}}),
   prisma.booking.count({where:{status:"pending_verification"}}),
   prisma.booking.count({where:{status:"pending_deposit"}}),
   prisma.booking.aggregate({where:{date:month,status:"confirmed"},_sum:{price:true,tierHours:true},_count:{_all:true}}),
   // Recorded payments/refunds for confirmed sessions in the current session month.
   prisma.bookingPayment.groupBy({by:["kind"],where:{booking:{date:month,status:"confirmed"},kind:{in:["payment","refund"]}},_sum:{amountCents:true}}),
   prisma.studioLead.count({where:{follow:{gt:"",lte:day}}}),
   prisma.$queryRaw<{count:bigint}[]>`SELECT count(*) AS count FROM public."StudioEdit" e JOIN public."Booking" b ON b.id=e.booking WHERE b.status='confirmed' AND e.stage<>'delivered' AND e.due>'' AND e.due<=${day}`,
   prisma.booking.groupBy({by:["date"],where:{date:month,status:"confirmed"},_count:{_all:true},orderBy:{date:"asc"}}),
  ]);
  const recorded=ledger.reduce((n,r)=>n+(r.kind==="payment"?1:-1)*(r._sum.amountCents??0),0)/100;
  return {day,monthLabel:day.slice(0,7),todayRows,todayCount,pendingReview,pendingDeposit,booked:monthBooked._sum.price??0,hours:monthBooked._sum.tierHours??0,monthCount:monthBooked._count._all,recorded,followups,edits:Number(edits[0]?.count??0),monthDays:monthDays.map(d=>({day:d.date.toISOString().slice(0,10),count:d._count._all}))};
 }catch(error){await recordIncident("admin.overview",error);throw Error("Overview unavailable")}
}
