import {Prisma,PrismaClient} from "@prisma/client";
import {validateRehearsal} from "./preflight.mjs";
validateRehearsal(process.env);
const db=new PrismaClient();
try{
 const [id]=await db.$queryRaw`SELECT current_database() AS db,current_user AS role, (SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR rolreplication FROM pg_roles WHERE rolname=current_user) AS privileged,has_schema_privilege(current_user,'public','CREATE') AS can_create, has_database_privilege(current_user,current_database(),'CREATE,TEMPORARY') AS db_create, EXISTS(SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.member WHERE r.rolname=current_user) AS role_membership, EXISTS(SELECT 1 FROM pg_database d JOIN pg_roles r ON r.oid=d.datdba WHERE d.datname=current_database() AND r.rolname=current_user) AS owns_db, has_database_privilege(current_user,'postgres','CONNECT') AS maintenance_connect, has_database_privilege(current_user,'template1','CONNECT') AS template_connect`;
 if(!id||id.db!=="vock_vps_rehearsal"||id.role!=="vock_rehearsal_runtime"||id.privileged||id.can_create||id.db_create||id.role_membership||id.owns_db||id.maintenance_connect||id.template_connect)throw Error("Incorrect rehearsal database role");
 const cols=await db.$queryRaw`SELECT c.relname::text AS tbl,a.attname::text AS col FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid WHERE n.nspname='public' AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped`;
 const actual=new Set(cols.map(c=>c.tbl+"."+c.col));
 if(Prisma.dmmf.datamodel.models.some(m=>m.fields.some(f=>f.kind!=="object"&&!actual.has((m.dbName??m.name)+"."+(f.dbName??f.name)))))throw Error("Restore and verify the reviewed schema first");
 const [guard]=await db.$queryRaw`SELECT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass('public."BookingCapacityGuard"') AND conname='BookingCapacityGuard_no_overlap' AND contype='x' AND convalidated) AS constraint_ok, EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public."Booking"') AND tgname='vock_booking_capacity_guard' AND tgenabled='A') AS trigger_ok,coalesce(has_table_privilege(current_user,to_regclass('public."BookingCapacityGuard"'),'INSERT,UPDATE,DELETE'),true) AS guard_write,(SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND pg_has_role(current_user,c.relowner,'MEMBER')) AS owned_tables,(has_table_privilege(current_user,'public."BookingPayment"','UPDATE,DELETE') OR has_table_privilege(current_user,'public."HoursEntry"','UPDATE,DELETE')) AS ledger_write`;
 if(!guard||!guard.constraint_ok||!guard.trigger_ok||guard.guard_write||Number(guard.owned_tables)!==0||guard.ledger_write)throw Error("Capacity or ledger checks failed");
 console.log("Rehearsal database readiness passed.");
}catch{console.error("Rehearsal startup blocked: local schema or permissions not verified.");process.exitCode=1;}
finally{await db.$disconnect();}
