-- Additive staging-only migration.
BEGIN;
DO $guard$ BEGIN IF current_database() <> 'vock_staging' OR current_user <> 'vock_staging_migrator' OR session_user <> 'vock_staging_migrator' THEN RAISE EXCEPTION 'Staging only'; END IF; END $guard$;
SET LOCAL lock_timeout='5s';
CREATE TABLE public."PublicRateLimit" (id text PRIMARY KEY,hits integer NOT NULL CHECK (hits>0),"expiresAt" timestamp(3) NOT NULL);
CREATE INDEX "PublicRateLimit_expiresAt_idx" ON public."PublicRateLimit" ("expiresAt");
CREATE INDEX "Booking_customerPhone_status_createdAt_idx" ON public."Booking" ("customerPhone",status,"createdAt");
CREATE INDEX "Booking_customerEmail_status_createdAt_idx" ON public."Booking" ("customerEmail",status,"createdAt");
REVOKE ALL ON public."PublicRateLimit" FROM PUBLIC,vock_staging_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON public."PublicRateLimit" TO vock_staging_runtime;
COMMIT;
