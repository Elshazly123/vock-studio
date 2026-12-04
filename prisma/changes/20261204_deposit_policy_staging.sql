-- Additive, staging only. No prior bookings modified.
BEGIN;
DO $guard$ BEGIN IF current_database() <> 'vock_staging' OR session_user <> 'vock_staging_migrator' OR current_user <> 'vock_staging_migrator' THEN RAISE EXCEPTION 'Staging migration only'; END IF; END $guard$;
CREATE TABLE public."DepositPolicy" (id text PRIMARY KEY CHECK (id='main'), "standardPercent" integer NOT NULL DEFAULT 20 CHECK ("standardPercent" BETWEEN 1 AND 100), "lowLocationPercent" integer NOT NULL DEFAULT 50 CHECK ("lowLocationPercent" BETWEEN 1 AND 100 AND "lowLocationPercent">="standardPercent"), "locationThreshold" double precision NOT NULL DEFAULT 1000 CHECK ("locationThreshold" BETWEEN 0 AND 1000000), "minimumAmount" double precision NOT NULL DEFAULT 0 CHECK ("minimumAmount" BETWEEN 0 AND 1000000), "updatedAt" timestamp(3) without time zone NOT NULL DEFAULT (clock_timestamp() AT TIME ZONE 'UTC'));
INSERT INTO public."DepositPolicy"(id) VALUES ('main');
REVOKE ALL ON public."DepositPolicy" FROM PUBLIC, vock_staging_runtime;
GRANT SELECT,INSERT,UPDATE ON public."DepositPolicy" TO vock_staging_runtime;
COMMIT;
