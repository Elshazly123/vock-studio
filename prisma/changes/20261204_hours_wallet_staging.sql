-- Staging only. Additive.
BEGIN;
DO $guard$ BEGIN IF current_database()<>'vock_staging' OR session_user<>'vock_staging_migrator' OR current_user<>'vock_staging_migrator' THEN RAISE EXCEPTION 'Staging only'; END IF; END $guard$;
SET LOCAL lock_timeout='5s';
CREATE TABLE public."HoursWallet" (id text PRIMARY KEY,"customerName" text NOT NULL,"customerPhone" text NOT NULL,"customerEmail" text NOT NULL,"totalHours" integer NOT NULL CHECK ("totalHours">0),"remainingHours" integer NOT NULL CHECK ("remainingHours">=0 AND "remainingHours"<="totalHours"),"paidAmount" double precision NOT NULL CHECK ("paidAmount">0),"expiresAt" timestamp(3) NOT NULL,"createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"createdBy" text NOT NULL);
CREATE TABLE public."HoursEntry" (id text PRIMARY KEY,"walletId" text NOT NULL REFERENCES public."HoursWallet"(id),"bookingId" text REFERENCES public."Booking"(id),kind text NOT NULL CHECK (kind IN ('purchase','redeem','restore')),hours integer NOT NULL CHECK (hours>0),"actorId" text NOT NULL,"createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE("bookingId",kind));
CREATE INDEX "HoursWallet_customerPhone_idx" ON public."HoursWallet" ("customerPhone");
CREATE INDEX "HoursWallet_expiresAt_idx" ON public."HoursWallet" ("expiresAt");
CREATE INDEX "HoursEntry_walletId_createdAt_idx" ON public."HoursEntry" ("walletId","createdAt");
REVOKE ALL ON public."HoursWallet",public."HoursEntry" FROM PUBLIC,vock_staging_runtime;
GRANT SELECT,INSERT,UPDATE ON public."HoursWallet" TO vock_staging_runtime;
GRANT SELECT,INSERT ON public."HoursEntry" TO vock_staging_runtime;
COMMIT;
