BEGIN;
SET LOCAL lock_timeout='5s';
DO $guard$ BEGIN
 IF current_database()<>'neondb' OR current_user<>'neondb_owner' OR current_setting('neon.branch_id',true) IS DISTINCT FROM 'br-muddy-scene-ax51a97t' THEN RAISE EXCEPTION 'Wrong production identity'; END IF;
 IF (SELECT count(*) FROM pg_tables WHERE schemaname='public')<>26 OR (SELECT count(*) FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped)<>208 THEN RAISE EXCEPTION 'Unexpected schema'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='vock_production_runtime' AND NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR rolreplication)) THEN RAISE EXCEPTION 'Unsafe runtime'; END IF;
END $guard$;
ALTER TABLE public."TeamMember" ADD COLUMN "canQuotations" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE public."Quotation" (
"id" TEXT PRIMARY KEY,"reference" TEXT UNIQUE NOT NULL,"token" TEXT UNIQUE NOT NULL,"template" TEXT NOT NULL,"client" TEXT NOT NULL,"project" TEXT NOT NULL,"lines" JSONB NOT NULL,"terms" TEXT NOT NULL,"subtotal" INTEGER NOT NULL,"discount" INTEGER NOT NULL,"total" INTEGER NOT NULL,"depositPercent" INTEGER NOT NULL,"deposit" INTEGER NOT NULL,"balance" INTEGER NOT NULL,"status" TEXT NOT NULL DEFAULT 'draft',"createdBy" TEXT NOT NULL,"expiresAt" TIMESTAMP(3) NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,"viewedAt" TIMESTAMP(3),"acceptedAt" TIMESTAMP(3));
CREATE INDEX "Quotation_createdAt_idx" ON public."Quotation"("createdAt");

REVOKE ALL ON public."Quotation" FROM PUBLIC,vock_production_runtime;
GRANT SELECT,INSERT,UPDATE ON public."Quotation" TO vock_production_runtime;

DO $final$ BEGIN IF (SELECT count(*) FROM pg_tables WHERE schemaname='public')<>27 OR (SELECT count(*) FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped)<>230 THEN RAISE EXCEPTION 'Release schema incomplete'; END IF; END $final$;
COMMIT;
