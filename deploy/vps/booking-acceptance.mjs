import {PrismaClient} from "@prisma/client";
import {randomUUID} from "node:crypto";
import {validateRehearsal} from "./preflight.mjs";
validateRehearsal(process.env);
const db=new PrismaClient(),prefix="qa-race-"+randomUUID(),ids=[prefix+"-a",prefix+"-b",prefix+"-c"];
const date=new Date("2099-06-01T00:00:00.000Z");
async function add(id,set,time){
 return db.$executeRaw`INSERT INTO public."Booking"(id,"setId","categoryId","tierHours","customerName","customerPhone","customerEmail",date,"startTime",price,"depositAmount",status,"updatedAt") VALUES (${id},${set},'qa-location',1,'Synthetic QA','00000000000','qa@example.invalid',${date},${time},400,200,'confirmed',CURRENT_TIMESTAMP)`;
}
try{
 const [identity]=await db.$queryRaw`SELECT current_database() AS db,current_user AS role`;
 if(identity.db!=="vock_vps_rehearsal"||identity.role!=="vock_rehearsal_runtime")throw Error("Wrong DB identity");
 if(await db.set.count({where:{id:{in:["qa-set-a","qa-set-b"]}}})!==2)throw Error("Synthetic fixtures missing");
 if(await db.booking.count({where:{date}}))throw Error("Synthetic QA date not empty");
 const race=await Promise.allSettled([add(ids[0],"qa-set-a","10:00"),add(ids[1],"qa-set-b","10:00")]);
 const accepted=race.filter(x=>x.status==="fulfilled"),rejected=race.filter(x=>x.status==="rejected");
 if(accepted.length!==1||rejected.length!==1||rejected[0].reason?.code!=="P2010"||String(rejected[0].reason?.meta?.code)!=="23P01")throw Error("Overlap rejection not verified");
 await add(ids[2],"qa-set-b","12:00");
 if(await db.booking.count({where:{id:{in:ids}}})!==2)throw Error("Unexpected accepted booking count");
 console.log("Synthetic DB acceptance: one overlapping request accepted, one rejected by exclusion constraint, next slot after one-hour turnover accepted.");
}catch{console.error("Synthetic booking acceptance failed; do not release.");process.exitCode=1;}
finally{
 try{await db.booking.deleteMany({where:{id:{in:ids}}});if(await db.booking.count({where:{id:{in:ids}}}))throw Error("Cleanup incomplete");}
 catch{console.error("Synthetic cleanup incomplete; inspect isolated database.");process.exitCode=1;}
 await db.$disconnect();
}
