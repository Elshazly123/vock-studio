-- OPERATOR ONLY. Candidate for the previously identified production branch; do not run until live identity, quota, maintenance window and a fresh verified backup are confirmed.
-- Run AFTER 20261204_production_release_candidate.sql if the exact 24-table/201-column intermediate schema is verified.
-- Never execute this automatically during a build. All changes are additive.
BEGIN;
DO $guard$ BEGIN
 IF current_database() IS DISTINCT FROM 'neondb' OR current_user IS DISTINCT FROM 'neondb_owner' OR session_user IS DISTINCT FROM 'neondb_owner' OR current_setting('neon.branch_id',true) IS DISTINCT FROM 'br-muddy-scene-ax51a97t' THEN RAISE EXCEPTION 'Wrong production database identity'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='vock_production_runtime' AND rolcanlogin AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls)) THEN RAISE EXCEPTION 'Production runtime role required'; END IF;
 IF (SELECT count(*) FROM pg_tables WHERE schemaname='public')<>24 OR (SELECT count(*) FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped)<>201 THEN RAISE EXCEPTION 'Intermediate schema differs; stop and review'; END IF;
END $guard$;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
CREATE TABLE public."ConversionVisit" (
 id text PRIMARY KEY CHECK (id ~ '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$'),
 source text NOT NULL CHECK (source IN ('facebook','instagram','google','tiktok','whatsapp','direct','other')),
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "sawPortfolio" boolean NOT NULL DEFAULT false,
 "openedBooking" boolean NOT NULL DEFAULT false
);
CREATE INDEX "ConversionVisit_createdAt_idx" ON public."ConversionVisit"("createdAt");
CREATE TABLE public."ConversionBooking" (
 "bookingId" text PRIMARY KEY,
 "visitId" text NOT NULL REFERENCES public."ConversionVisit"(id) ON DELETE CASCADE
);
CREATE INDEX "ConversionBooking_visitId_idx" ON public."ConversionBooking"("visitId");
REVOKE ALL ON public."ConversionVisit",public."ConversionBooking" FROM PUBLIC,vock_production_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON public."ConversionVisit" TO vock_production_runtime;
GRANT SELECT,INSERT ON public."ConversionBooking" TO vock_production_runtime;

DO $final$ BEGIN
 IF (SELECT count(*) FROM pg_tables WHERE schemaname='public')<>26 OR (SELECT count(*) FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped)<>208 THEN RAISE EXCEPTION 'Conversion schema incomplete'; END IF;
 IF NOT has_table_privilege('vock_production_runtime','public."ConversionVisit"','SELECT') OR NOT has_table_privilege('vock_production_runtime','public."ConversionVisit"','INSERT') OR NOT has_table_privilege('vock_production_runtime','public."ConversionVisit"','UPDATE') OR NOT has_table_privilege('vock_production_runtime','public."ConversionVisit"','DELETE') OR NOT has_table_privilege('vock_production_runtime','public."ConversionBooking"','SELECT') OR NOT has_table_privilege('vock_production_runtime','public."ConversionBooking"','INSERT') OR has_table_privilege('vock_production_runtime','public."ConversionBooking"','UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_table_privilege('vock_production_runtime','public."ConversionVisit"','TRUNCATE,REFERENCES,TRIGGER') THEN RAISE EXCEPTION 'Conversion runtime grants differ'; END IF;
END $final$;
COMMIT;
