import {getCurrentUser} from "@/lib/session";
import {prisma} from "@/lib/prisma";
import {costCsv,reportMonth} from "@/lib/whatsapp-operations";
export const dynamic="force-dynamic";
export async function GET(req:Request){
 const user=await getCurrentUser();
 if(!user?.isOwner)return new Response("Forbidden",{status:403,headers:{"Cache-Control":"no-store"}});
 const month=reportMonth(new URL(req.url).searchParams.get("month"));
 const groups=await prisma.whatsAppMessage.groupBy({by:["kind","status"],where:{month},_count:{_all:true},_sum:{estimatedMicros:true}});
 const csv=costCsv(month,groups.map(g=>({kind:g.kind,status:g.status,count:g._count._all,micros:g._sum.estimatedMicros??0})));
 return new Response(csv,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="vock-whatsapp-costs-'+month+'.csv"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
