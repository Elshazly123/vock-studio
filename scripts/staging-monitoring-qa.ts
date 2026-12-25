import {prisma} from "../src/lib/prisma";
import {storeIncident} from "../src/lib/incidents";
import {incidentHour} from "../src/lib/incident-policy";

// No Production access, no external calls, no lasting fixture. The caller
// already checks the approved staging database identity and strict TLS.
export async function runStagingMonitoringQA(){
 if(process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!=="vock-portfolio-v2")return;
 const rolledBack=new Error("monitoring diagnostic rollback");
 const at=new Date("2000-01-01T00:00:00.000Z");
 const label={hour:incidentHour(at),operation:"email.send",code:"provider_auth"};
 try{
  await prisma.$transaction(async tx=>{
   const before=await tx.studioIncident.findUnique({where:{hour_operation_code:label}});
   await storeIncident(tx,label.operation,label.code,at);
   await storeIncident(tx,label.operation,label.code,at);
   const rows=await tx.studioIncident.groupBy({by:["operation","code"],where:label,_sum:{hits:true}});
   if(rows.length!==1||rows[0]._sum.hits!==(before?.hits??0)+2)throw Error("Monitoring aggregation mismatch");
   throw rolledBack;
  });
 }catch(error){if(error!==rolledBack)throw error;}
 console.log("Staging monitoring: incident write, hourly aggregation and transaction rollback passed.");
}
