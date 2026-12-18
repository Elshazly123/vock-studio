import {prisma} from "./prisma";
import {safeLabels,incidentHour} from "./incident-policy";
import {safeFailureCode} from "./observability";
export async function recordIncident(operation:string,error:unknown){
 const label=safeLabels(operation,safeFailureCode(error));
 const now=new Date();
 // Persist a bounded, hourly aggregate. No raw messages, identifiers, tokens or URLs.
 console.error(JSON.stringify({type:"vock.incident",...label,time:now.toISOString()}));
 try {
  await prisma.studioIncident.upsert({where:{hour_operation_code:{hour:incidentHour(now),...label}},create:{hour:incidentHour(now),...label,lastSeen:now},update:{hits:{increment:1},lastSeen:now}});
  if(Math.random()<0.025)await prisma.studioIncident.deleteMany({where:{lastSeen:{lt:new Date(now.getTime()-30*86400000)}}});
 } catch {console.error(JSON.stringify({type:"vock.incident_storage_unavailable",operation:label.operation}));}
}
export async function observed<T>(operation:string,run:()=>Promise<T>):Promise<T>{
 try{return await run()}catch(error){await recordIncident(operation,error);throw error}
}
