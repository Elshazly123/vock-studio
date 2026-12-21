import {getCurrentUser} from "@/lib/session";
import {prisma} from "@/lib/prisma";
import {csvCell} from "@/lib/csv";
export const dynamic="force-dynamic";
export async function GET(){
 const user=await getCurrentUser();if(!user?.canBookings)return new Response("Forbidden",{status:403});
 const encoder=new TextEncoder();let cursor:string|undefined;let done=false;
 const stream=new ReadableStream<Uint8Array>({
 start(controller){controller.enqueue(encoder.encode("\uFEFF"+["الاسم","الموبايل","اللوكيشن","الخدمة","المدة","التاريخ","الوقت","السعر","العربون","الحالة","الأرشيف"].map(csvCell).join(",")+"\n"));},
 async pull(controller){
  if(done)return controller.close();
  try{
   const rows=await prisma.booking.findMany({take:250,...(cursor?{cursor:{id:cursor},skip:1}:{}),orderBy:{id:"asc"},select:{id:true,customerName:true,customerPhone:true,tierHours:true,date:true,startTime:true,price:true,depositAmount:true,status:true,archivedAt:true,set:{select:{name:true}},category:{select:{label:true}}}});
   if(!rows.length){done=true;controller.close();return;}
   cursor=rows[rows.length-1].id;
   controller.enqueue(encoder.encode(rows.map(b=>[b.customerName,b.customerPhone,b.set.name,b.category.label,String(b.tierHours),b.date.toISOString().slice(0,10),b.startTime,String(b.price),String(b.depositAmount),b.status,b.archivedAt?"نعم":"لا"].map(csvCell).join(",")).join("\n")+"\n"));
  }catch{done=true;controller.error(new Error("Export failed"));}
 }});
 return new Response(stream,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=vock-bookings.csv","Cache-Control":"private, no-store"}});
}

