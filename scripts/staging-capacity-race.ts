import { PrismaClient, Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { verifyPreviewEnvironment } from "../src/lib/deployment";

export async function runStagingCapacityRace() {
  if (process.env.VOCK_STAGING_RACE_TEST !== "20261204" && !(process.env.VERCEL_ENV==="preview" && process.env.VERCEL_GIT_COMMIT_REF==="vock-portfolio-v2")) return;
  if (process.env.VERCEL_ENV !== "preview" || process.env.VERCEL_GIT_COMMIT_REF !== "vock-portfolio-v2" ||
      process.env.STAGING_DATABASE_HOST !== "ep-gentle-pond-betbuasj.c-9.us-east-2.aws.neon.tech" ||
      process.env.STAGING_DATABASE_NAME !== "vock_staging" || process.env.STAGING_DATABASE_USER !== "vock_staging_runtime")
    throw new Error("Race test requires exact isolated staging environment");
  verifyPreviewEnvironment();
  const clients = [new PrismaClient(), new PrismaClient()];
  const ids = [randomUUID(), randomUUID()].map(id => "qa-race-" + id);
  const date = new Date("2099-12-06T00:00:00Z");
  const connections: { pid: number; started: Date }[] = [];
  let release!: () => void;
  let ready = 0;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const timer = setTimeout(release, 10000);
  try {
    const db = clients[0];
    const identity = await db.$queryRaw<{ db: string; role: string }[]>`SELECT current_database() AS db,current_user AS role`;
    if (identity[0]?.db !== "vock_staging" || identity[0]?.role !== "vock_staging_runtime") throw new Error("Wrong database");
    const sets = await db.set.findMany({where:{isActive:true},select:{id:true},orderBy:{id:"asc"},take:2});
    const cat = await db.pricingCategory.findFirst({where:{isActive:true},select:{id:true}});
    if (sets.length !== 2 || !cat) throw new Error("Missing test catalog");
    if (await db.booking.count({where:{date:{gte:new Date("2099-12-05T00:00:00Z"),lt:new Date("2099-12-08T00:00:00Z")},status:{not:"cancelled"}}})) throw new Error("Test dates occupied");
    const results = await Promise.allSettled(clients.map((client,i)=>client.$transaction(async tx=>{
      const [conn] = await tx.$queryRaw<{pid:number;started:Date}[]>`SELECT pg_backend_pid() AS pid, clock_timestamp() AS started`;
      connections[i] = conn;
      ready++;
      if (ready === 2) release();
      await gate;
      if (ready !== 2 || connections[0].pid === connections[1].pid) throw new Error("Independent simultaneous connections not established");
      await tx.$executeRaw`INSERT INTO public."Booking"(id,"setId","categoryId","tierHours","customerName","customerPhone","customerEmail",date,"startTime",price,"depositAmount",status,"updatedAt")
       VALUES (${ids[i]},${sets[i].id},${cat.id},2,'QA CAPACITY RACE','01000000000','qa@example.invalid',${date},'12:00',0,0,'confirmed',CURRENT_TIMESTAMP)`;
      await tx.$queryRaw`SELECT 1 AS held FROM pg_sleep(2)`;
      return true;
    },{maxWait:15000,timeout:25000,isolationLevel:Prisma.TransactionIsolationLevel.ReadCommitted})));
    const accepted = results.filter(r=>r.status==="fulfilled").length;
    const excluded = results.filter(r=>r.status==="rejected" && r.reason instanceof Prisma.PrismaClientKnownRequestError && r.reason.code==="P2010" && String(r.reason.meta?.code)==="23P01").length;
    const persisted = await db.booking.count({where:{id:{in:ids}}});
    console.log("STAGING CAPACITY RACE:", JSON.stringify({independentConnections:connections.length===2 && connections[0].pid!==connections[1].pid,bothReadyBeforeWrite:ready===2,accepted,excluded,persisted}));
    if (accepted!==1 || excluded!==1 || persisted!==1) throw new Error("Capacity race did not prove exactly one winner");
  } finally {
    clearTimeout(timer);
    try {
      await clients[0].booking.deleteMany({where:{id:{in:ids},customerName:"QA CAPACITY RACE",date}});
      const remaining=await clients[0].booking.count({where:{id:{in:ids}}});
      console.log("STAGING CAPACITY RACE CLEANUP:",remaining);
      if (remaining!==0) throw new Error("Race fixture cleanup failed");
    } finally { await Promise.all(clients.map(c=>c.$disconnect())); }
  }
}
