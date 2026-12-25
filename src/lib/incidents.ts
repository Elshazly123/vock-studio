import type {Prisma} from "@prisma/client";
import {prisma} from "./prisma";
import {safeLabels,incidentHour,isExpectedFrameworkResponse} from "./incident-policy";
import {safeFailureCode} from "./observability";

const recordedErrors=new WeakSet<object>();
type IncidentStore=Pick<Prisma.TransactionClient,"studioIncident">;
export async function storeIncident(db:IncidentStore,operation:unknown,code:unknown,now:Date){
 const label=safeLabels(operation,code),hour=incidentHour(now);
 return db.studioIncident.upsert({where:{hour_operation_code:{hour,...label}},create:{hour,...label,lastSeen:now},update:{hits:{increment:1},lastSeen:now}});
}
export async function recordIncidentCode(operation:unknown,code:unknown){
 const label=safeLabels(operation,code),now=new Date();
 // Logs remain available independently from the database. No raw exception or payload.
 console.error(JSON.stringify({type:"vock.incident",...label,time:now.toISOString()}));
 try {
  await storeIncident(prisma,label.operation,label.code,now);
  if(Math.random()<0.025)await prisma.studioIncident.deleteMany({where:{lastSeen:{lt:new Date(now.getTime()-30*86400000)}}});
 } catch {console.error(JSON.stringify({type:"vock.incident_storage_unavailable",operation:label.operation}));}
}
export async function recordIncident(operation:string,error:unknown){
 if(isExpectedFrameworkResponse(error))return;
 if(typeof error==="object"&&error!==null){
  if(recordedErrors.has(error))return;
  recordedErrors.add(error);
 }
 await recordIncidentCode(operation,safeFailureCode(error));
}
export async function observed<T>(operation:string,run:()=>Promise<T>):Promise<T>{
 try{return await run()}catch(error){await recordIncident(operation,error);throw error}
}
