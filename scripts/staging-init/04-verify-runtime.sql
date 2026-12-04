-- Connect as vock_staging_runtime using the independently verified staging
-- endpoint. Run the whole script at once. The write probe is rolled back.
BEGIN;
SET LOCAL statement_timeout = '30s';

DO $verify$
DECLARE
  probe_id text := '__vock_runtime_probe_' || txid_current()::text;
  row_count_probe integer;
  expected record;
  perm text;
  relation_oid oid;
  runtime_oid oid;
BEGIN
  IF current_database() <> 'vock_staging'
     OR session_user <> 'vock_staging_runtime'
     OR current_user <> 'vock_staging_runtime' THEN
    RAISE EXCEPTION 'This check requires a direct, authenticated staging runtime connection.';
  END IF;
  SELECT oid INTO runtime_oid FROM pg_roles
  WHERE rolname = current_user AND rolcanlogin
    AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls);
  IF runtime_oid IS NULL OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member = runtime_oid) THEN
    RAISE EXCEPTION 'The runtime login has unexpected role privileges or memberships.';
  END IF;
  IF NOT has_database_privilege(current_user, current_database(), 'CONNECT')
     OR NOT has_schema_privilege(current_user, 'public', 'USAGE')
     OR has_database_privilege(current_user, current_database(), 'CREATE')
     OR has_database_privilege(current_user, current_database(), 'TEMPORARY')
     OR EXISTS (
       SELECT 1 FROM pg_namespace
       WHERE nspname !~ '^pg_' AND has_schema_privilege(current_user, oid, 'CREATE')
     ) THEN
    RAISE EXCEPTION 'Runtime database or schema privileges differ from the staging policy.';
  END IF;

  FOR expected IN SELECT * FROM (VALUES
    ('Set', true, true), ('PricingCategory', true, true), ('PricingTier', true, true),
    ('Booking', true, true), ('TeamMember', true, true), ('Coupon', true, true),
    ('PortfolioCategory', true, true), ('PortfolioProject', true, true),
    ('BlockedSlot', false, true), ('WaitlistEntry', false, true),
    ('SiteSettings', true, false), ('PortfolioSettings', true, false)
  ) AS allowed(table_name, can_update, can_delete) LOOP
    relation_oid := to_regclass(format('public.%I', expected.table_name));
    IF relation_oid IS NULL
       OR EXISTS (SELECT 1 FROM pg_class WHERE oid = relation_oid AND relowner = runtime_oid)
       OR NOT has_table_privilege(current_user, relation_oid, 'SELECT')
       OR NOT has_table_privilege(current_user, relation_oid, 'INSERT')
       OR has_table_privilege(current_user, relation_oid, 'UPDATE') <> expected.can_update
       OR has_table_privilege(current_user, relation_oid, 'DELETE') <> expected.can_delete THEN
      RAISE EXCEPTION 'Unexpected runtime privileges on %.', expected.table_name;
    END IF;
    FOREACH perm IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] LOOP
      IF has_table_privilege(current_user, relation_oid, perm || ' WITH GRANT OPTION')
         OR (perm IN ('TRUNCATE','REFERENCES','TRIGGER') AND has_table_privilege(current_user, relation_oid, perm)) THEN
        RAISE EXCEPTION 'Excess runtime privilege on %.', expected.table_name;
      END IF;
    END LOOP;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM public."SiteSettings" WHERE id = 'main'
      AND "whatsappNumber" = '' AND "transferNumber" = 'STAGING — DO NOT TRANSFER'
  ) THEN
    RAISE EXCEPTION 'Staging contact or payment placeholders are missing.';
  END IF;

  INSERT INTO public."PortfolioCategory" (id, slug, "nameEn", "nameAr", position)
  VALUES (probe_id, probe_id, 'Runtime probe', 'اختبار', 0);
  UPDATE public."PortfolioCategory" SET position = 1 WHERE id = probe_id;
  GET DIAGNOSTICS row_count_probe = ROW_COUNT;
  IF row_count_probe <> 1 THEN RAISE EXCEPTION 'Runtime update probe failed.'; END IF;
  DELETE FROM public."PortfolioCategory" WHERE id = probe_id;
  GET DIAGNOSTICS row_count_probe = ROW_COUNT;
  IF row_count_probe <> 1 THEN RAISE EXCEPTION 'Runtime delete probe failed.'; END IF;

  BEGIN
    EXECUTE format('CREATE TABLE public.%I (id integer)', probe_id);
    RAISE EXCEPTION 'Runtime DDL unexpectedly succeeded.';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END
$verify$;

SELECT current_database() AS database_name, session_user AS login_role,
  (SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()) AS backend_tls,
  (SELECT count(*) FROM public."Set") AS catalog_sets,
  (SELECT count(*) FROM public."PricingCategory") AS pricing_categories,
  (SELECT count(*) FROM public."PricingTier") AS pricing_tiers,
  (SELECT count(*) FROM public."PortfolioCategory") AS portfolio_categories,
  (SELECT count(*) FROM public."PortfolioProject") AS portfolio_projects,
  EXISTS (SELECT 1 FROM public."TeamMember" WHERE username = 'admin' AND "isOwner") AS staging_admin_ready,
  'Runtime grants and rolled-back CRUD probe passed' AS verification;
ROLLBACK;
