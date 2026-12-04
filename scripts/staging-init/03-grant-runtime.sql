-- Run after schema and catalog setup. Changes only this staging database.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
SET LOCAL search_path = public, pg_catalog;

DO $guard$
BEGIN
  IF current_database() <> 'vock_staging'
     OR session_user <> 'vock_staging_migrator'
     OR current_user <> 'vock_staging_migrator' THEN
    RAISE EXCEPTION 'Use vock_staging as vock_staging_migrator on the independently verified Neon staging project.';
  END IF;
END
$guard$;

DO $runtime_guard$
DECLARE
  runtime_oid oid;
BEGIN
  SELECT oid INTO runtime_oid FROM pg_roles
  WHERE rolname = 'vock_staging_runtime' AND rolcanlogin
    AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls);
  IF runtime_oid IS NULL OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member = runtime_oid) THEN
    RAISE EXCEPTION 'Use a dedicated SQL-created runtime login with no privileged attributes or role memberships.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_database WHERE datname = current_database() AND datdba = runtime_oid)
     OR EXISTS (SELECT 1 FROM pg_namespace WHERE nspowner = runtime_oid)
     OR EXISTS (SELECT 1 FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relowner = runtime_oid) THEN
    RAISE EXCEPTION 'The staging runtime login must not own this database, schemas or tables.';
  END IF;
END
$runtime_guard$;

-- PostgreSQL privileges are additive. Removing these PUBLIC grants ensures the
-- runtime cannot inherit CREATE or TEMP through PUBLIC in the staging database.
REVOKE CREATE, TEMPORARY ON DATABASE vock_staging FROM PUBLIC, vock_staging_runtime;
REVOKE CREATE ON SCHEMA public FROM PUBLIC, vock_staging_runtime;
GRANT CONNECT ON DATABASE vock_staging TO vock_staging_runtime;
GRANT USAGE ON SCHEMA public TO vock_staging_runtime;

REVOKE ALL PRIVILEGES ON TABLE
  public."Set", public."PricingCategory", public."PricingTier", public."Booking",
  public."TeamMember", public."BlockedSlot", public."SiteSettings", public."Coupon",
  public."WaitlistEntry", public."PortfolioCategory", public."PortfolioProject",
  public."PortfolioSettings"
FROM PUBLIC, vock_staging_runtime;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public."Set", public."PricingCategory", public."PricingTier", public."Booking",
  public."TeamMember", public."Coupon", public."PortfolioCategory", public."PortfolioProject"
TO vock_staging_runtime;

GRANT SELECT, INSERT, DELETE ON TABLE public."BlockedSlot", public."WaitlistEntry"
TO vock_staging_runtime;

GRANT SELECT, INSERT, UPDATE ON TABLE public."SiteSettings", public."PortfolioSettings"
TO vock_staging_runtime;

-- Prisma uses text identifiers, so these models need no sequence grants.
DO $verify_effective_ddl$
BEGIN
  IF has_database_privilege('vock_staging_runtime', 'vock_staging', 'CREATE')
     OR has_database_privilege('vock_staging_runtime', 'vock_staging', 'TEMPORARY')
     OR EXISTS (
       SELECT 1 FROM pg_namespace
       WHERE nspname !~ '^pg_' AND has_schema_privilege('vock_staging_runtime', oid, 'CREATE')
     ) THEN
    RAISE EXCEPTION 'The runtime login still has effective privileges to create database objects.';
  END IF;
END
$verify_effective_ddl$;

COMMIT;
