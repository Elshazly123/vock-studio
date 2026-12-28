import {Prisma,PrismaClient} from "@prisma/client";
import {verifyProductionEnvironment,applicationDatabaseUrl} from "../src/lib/deployment";
import {verifyDatabaseTransport} from "./verify-database-transport";

export async function checkProductionReadiness(){
 if(process.env.VERCEL_ENV!=="production")return;
 verifyProductionEnvironment();
 const url=applicationDatabaseUrl();
 if(!url)throw Error("Dedicated Production database URL missing");
 await verifyDatabaseTransport(url);
 const db=new PrismaClient({datasourceUrl:url});
 try{
  const [identity]=await db.$queryRaw<{db:string;role:string;branch_id:string;tls:boolean;privileged:boolean}[]>`
   SELECT current_database() AS db,current_user AS role,current_setting('neon.branch_id',true) AS branch_id,
   coalesce((SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()),false) AS tls,
   (SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls FROM pg_roles WHERE rolname=current_user) AS privileged
  `;
  if(!identity||identity.db!==process.env.PRODUCTION_DATABASE_NAME||identity.role!==process.env.PRODUCTION_DATABASE_USER||identity.branch_id!==process.env.PRODUCTION_DATABASE_BRANCH_ID||identity.privileged)throw Error("Production identity or role privileges failed");
  // Neon terminates client TLS at its proxy. pg_stat_ssl observes the backend hop, not the client. The independent verified TLS handshake above and strict Prisma connection options are mandatory.
  const columns=await db.$queryRaw<{table_name:string;column_name:string}[]>`
    SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public'
  `;
  // AccountAudit has column-level access only, and BookingCapacityGuard has limited column-level read access, never writes.
  const tableColumns=await db.$queryRaw<{table_name:string;column_name:string}[]>`
    SELECT c.relname::text AS table_name,a.attname::text AS column_name
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid
    WHERE n.nspname='public' AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped
  `;
  const actual=new Set(tableColumns.map(c=>c.table_name+"."+c.column_name));
  const missing=Prisma.dmmf.datamodel.models.flatMap(m=>m.fields.filter(f=>f.kind!=="object").map(f=>(m.dbName??m.name)+"."+(f.dbName??f.name))).filter(c=>!actual.has(c));
  if(missing.length)throw Error("Production schema requires reviewed additive migration");
  if(!columns.some(c=>c.table_name==="Booking"&&c.column_name==="id"))throw Error("Production runtime cannot read bookings");
  const [guard]=await db.$queryRaw<{constraint_ok:boolean;trigger_ok:boolean;guard_write:boolean;owned_tables:bigint;ledger_write:boolean}[]>`
   SELECT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass('public."BookingCapacityGuard"') AND conname='BookingCapacityGuard_no_overlap' AND contype='x' AND convalidated) AS constraint_ok,
   EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public."Booking"') AND tgname='vock_booking_capacity_guard' AND tgenabled='A') AS trigger_ok,
   coalesce(has_table_privilege(current_user,to_regclass('public."BookingCapacityGuard"'),'INSERT,UPDATE,DELETE'),true) AS guard_write,
   (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND pg_has_role(current_user,c.relowner,'MEMBER')) AS owned_tables,
   (has_table_privilege(current_user,'public."BookingPayment"','UPDATE,DELETE') OR has_table_privilege(current_user,'public."HoursEntry"','UPDATE,DELETE')) AS ledger_write
  `;
  if(!guard||!guard.constraint_ok||!guard.trigger_ok||guard.guard_write||Number(guard.owned_tables)!==0||guard.ledger_write)throw Error("Production booking capacity or ledger permissions failed");
  const [conversion]=await db.$queryRaw<{grants_ok:boolean;excess_grants:boolean;link_fk_ok:boolean}[]>`
   SELECT
    (has_table_privilege(current_user,'public."ConversionVisit"','SELECT') AND has_table_privilege(current_user,'public."ConversionVisit"','INSERT') AND has_table_privilege(current_user,'public."ConversionVisit"','UPDATE') AND has_table_privilege(current_user,'public."ConversionVisit"','DELETE') AND has_table_privilege(current_user,'public."ConversionBooking"','SELECT') AND has_table_privilege(current_user,'public."ConversionBooking"','INSERT')) AS grants_ok,
    (has_table_privilege(current_user,'public."ConversionBooking"','UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_table_privilege(current_user,'public."ConversionVisit"','TRUNCATE,REFERENCES,TRIGGER')) AS excess_grants,
    EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass('public."ConversionBooking"') AND confrelid=to_regclass('public."ConversionVisit"') AND contype='f' AND confdeltype='c' AND convalidated) AS link_fk_ok
  `;
  if(!conversion?.grants_ok||conversion.excess_grants||!conversion.link_fk_ok)throw Error("Production conversion schema or runtime privileges failed");
  const [quotation]=await db.$queryRaw<{grants_ok:boolean;excess_grants:boolean}[]>`
   SELECT (has_table_privilege(current_user,'public."Quotation"','SELECT') AND has_table_privilege(current_user,'public."Quotation"','INSERT') AND has_table_privilege(current_user,'public."Quotation"','UPDATE')) AS grants_ok,
   has_table_privilege(current_user,'public."Quotation"','DELETE,TRUNCATE,REFERENCES,TRIGGER') AS excess_grants
  `;
  if(!quotation?.grants_ok||quotation.excess_grants)throw Error("Production quotation permissions failed");
  const [workflow]=await db.$queryRaw<{safe:boolean}[]>`
    SELECT (has_column_privilege(current_user,'public."BookingCapacityGuard"','bookingId','SELECT') AND has_column_privilege(current_user,'public."BookingCapacityGuard"','slot','SELECT') AND NOT has_table_privilege(current_user,'public."BookingCapacityGuard"','SELECT') AND
     (SELECT bool_and(has_table_privilege(current_user,format('public.%I',t),'SELECT') AND has_table_privilege(current_user,format('public.%I',t),'INSERT') AND has_table_privilege(current_user,format('public.%I',t),'UPDATE') AND NOT has_table_privilege(current_user,format('public.%I',t),'TRUNCATE,REFERENCES,TRIGGER')) FROM unnest(ARRAY['StudioLead','StudioEdit','StudioLink','StudioQuote','StudioShowcase','StudioEvent','StudioIncident']) AS t) AND
     has_table_privilege(current_user,'public."StudioLink"','DELETE') AND has_table_privilege(current_user,'public."StudioIncident"','DELETE')) AS safe
  `;
  if(!workflow?.safe)throw Error("Production studio workflow or monitoring privileges failed");
  // Owner-only activity log and audited admin writes require these non-secret summary columns.
  const [audit]=await db.$queryRaw<{can_read:boolean;immutable:boolean}[]>`
   SELECT (SELECT bool_and(has_column_privilege(current_user,'public."AccountAudit"',c,'SELECT'))
           FROM unnest(ARRAY['id','actorId','memberId','event','createdAt']) c) can_read,
          NOT has_table_privilege(current_user,'public."AccountAudit"','UPDATE,DELETE,TRUNCATE') immutable
  `;
  if(!audit?.can_read||!audit.immutable)throw Error("Production account activity read/write protection failed");
  const [waGrants]=await db.$queryRaw<{safe:boolean}[]>`
   SELECT bool_and(has_table_privilege(current_user,format('public.%I',t),'SELECT') AND has_table_privilege(current_user,format('public.%I',t),'INSERT') AND has_table_privilege(current_user,format('public.%I',t),'UPDATE') AND NOT has_table_privilege(current_user,format('public.%I',t),'DELETE,TRUNCATE,REFERENCES,TRIGGER')) AS safe FROM unnest(ARRAY['WhatsAppControl','WhatsAppJob']) AS t
  `;
  const waControl=await db.whatsAppControl.findUnique({where:{id:"main"}});
  if(!waGrants?.safe||!waControl||waControl.monthlyLimitMicros<0||waControl.monthlyLimitMicros>2000000)throw Error("Production WhatsApp manager readiness failed");
  const [policy,portfolio]=await Promise.all([db.depositPolicy.findUnique({where:{id:"main"},select:{id:true}}),db.portfolioProject.count({where:{publishedAt:{not:null}}})]);
  if(!policy||portfolio===0)throw Error("Production policy or published portfolio is not initialized");
  console.log("Production read-only readiness checks passed.");
 } finally{await db.$disconnect();}
}

