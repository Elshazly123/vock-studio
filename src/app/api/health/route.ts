import { prisma } from "@/lib/prisma";
import { operationalEvent,safeFailureCode } from "@/lib/observability";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(){
 const start=Date.now();
 try{
  await prisma.$queryRaw`SELECT 1`;
  return Response.json({status:"ok"},{headers:{"Cache-Control":"no-store"}});
 }catch(e){
  operationalEvent("health.database","error",start,safeFailureCode(e));
  return Response.json({status:"unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
 }
}
