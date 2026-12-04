-- Staging only; additive. Review separately for production.
BEGIN;
DO $guard$ BEGIN IF current_database() <> 'vock_staging' OR current_user <> 'vock_staging_migrator' OR session_user <> 'vock_staging_migrator' THEN RAISE EXCEPTION 'Staging only'; END IF; END $guard$;
SET LOCAL lock_timeout='5s';
ALTER TABLE public."Booking" ADD COLUMN "requestKey" text;
CREATE UNIQUE INDEX "Booking_requestKey_key" ON public."Booking" ("requestKey");
CREATE INDEX "Booking_date_status_idx" ON public."Booking" (date,status);
CREATE INDEX "Booking_couponCode_status_createdAt_idx" ON public."Booking" ("couponCode",status,"createdAt");
CREATE INDEX "Booking_status_date_idx" ON public."Booking" (status,date);
CREATE TABLE public."BookingAudit" (id text PRIMARY KEY,"bookingId" text NOT NULL,"actorId" text,event text NOT NULL,"previousStatus" text,"createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "BookingAudit_bookingId_createdAt_idx" ON public."BookingAudit" ("bookingId","createdAt");
REVOKE ALL ON public."BookingAudit" FROM PUBLIC,vock_staging_runtime;
GRANT SELECT,INSERT ON public."BookingAudit" TO vock_staging_runtime;
COMMIT;
