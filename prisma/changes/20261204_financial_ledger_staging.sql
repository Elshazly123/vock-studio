BEGIN;
DO $g$ BEGIN IF current_database()<>'vock_staging' OR session_user<>'vock_staging_migrator' OR current_user<>'vock_staging_migrator' THEN RAISE EXCEPTION 'Staging only'; END IF; END $g$;
SET LOCAL lock_timeout='5s';
CREATE TABLE public."BookingPayment" (id text PRIMARY KEY,"bookingId" text NOT NULL REFERENCES public."Booking"(id) ON DELETE RESTRICT,kind text NOT NULL CHECK(kind IN ('payment','refund')),"amountCents" integer NOT NULL CHECK("amountCents">0 AND "amountCents"<=100000000),"actorId" text NOT NULL,method text NOT NULL CHECK(method IN ('cash','transfer','other')),reason text NOT NULL CHECK(length(reason) BETWEEN 2 AND 500),"createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "BookingPayment_bookingId_createdAt_idx" ON public."BookingPayment" ("bookingId","createdAt");
REVOKE ALL ON public."BookingPayment" FROM PUBLIC,vock_staging_runtime;
GRANT SELECT,INSERT ON public."BookingPayment" TO vock_staging_runtime;
COMMIT;
