-- Additive fields and revised ledger constraint; no rows removed.
BEGIN;
DO $g$ BEGIN IF current_database()<>'vock_staging' OR session_user<>'vock_staging_migrator' OR current_user<>'vock_staging_migrator' THEN RAISE EXCEPTION 'Staging only'; END IF; END $g$;
SET LOCAL lock_timeout='5s';
ALTER TABLE public."DepositPolicy" ADD COLUMN "cancellationHours" integer NOT NULL DEFAULT 24 CHECK ("cancellationHours" BETWEEN 0 AND 168);
ALTER TABLE public."BookingAudit" ADD COLUMN details jsonb;
ALTER TABLE public."HoursEntry" DROP CONSTRAINT "HoursEntry_kind_check", ADD CONSTRAINT "HoursEntry_kind_check" CHECK (kind IN ('purchase','redeem','restore','adjust_debit','adjust_credit'));
ALTER TABLE public."HoursEntry" DROP CONSTRAINT "HoursEntry_bookingId_kind_key";
CREATE UNIQUE INDEX "HoursEntry_single_redeem_restore" ON public."HoursEntry" ("bookingId",kind) WHERE kind IN ('redeem','restore');
CREATE INDEX "HoursEntry_bookingId_kind_idx" ON public."HoursEntry" ("bookingId",kind);
COMMIT;
