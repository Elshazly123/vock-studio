-- Additive migration; no change to existing bookings or customer data.
BEGIN;
DO $guard$ BEGIN IF current_database() <> 'vock_staging' OR current_user <> 'vock_staging_migrator' OR session_user <> 'vock_staging_migrator' THEN RAISE EXCEPTION 'Staging only'; END IF; END $guard$;
SET LOCAL lock_timeout='5s';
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
REVOKE ALL ON public."ConversionVisit",public."ConversionBooking" FROM PUBLIC,vock_staging_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON public."ConversionVisit" TO vock_staging_runtime;
GRANT SELECT,INSERT ON public."ConversionBooking" TO vock_staging_runtime;
COMMIT;
