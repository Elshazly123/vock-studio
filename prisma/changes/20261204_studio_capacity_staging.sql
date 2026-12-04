-- Staging only. Backup and inspect existing active conflicts before applying.
-- Two-dimensional exclusion: overlapping studio time AND overlapping reservation validity.
-- The runtime role cannot change guard rows; the trigger works for all application versions.
BEGIN;
SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

DO $guard$
BEGIN
 IF current_database() <> 'vock_staging' OR session_user <> 'vock_staging_migrator' OR current_user <> 'vock_staging_migrator' THEN
  RAISE EXCEPTION 'Use only the verified staging database and migrator';
 END IF;
END
$guard$;

LOCK TABLE public."Booking" IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE public."BookingCapacityGuard" (
 "bookingId" text PRIMARY KEY REFERENCES public."Booking"(id) ON DELETE CASCADE,
 "slot" tsrange NOT NULL,
 "activeWindow" tsrange NOT NULL,
 CONSTRAINT "BookingCapacityGuard_no_overlap" EXCLUDE USING gist ("slot" WITH &&, "activeWindow" WITH &&)
);

REVOKE ALL ON TABLE public."BookingCapacityGuard" FROM PUBLIC, vock_staging_runtime;

CREATE FUNCTION public.vock_sync_booking_capacity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $fn$
DECLARE
 checked_at timestamp := clock_timestamp() AT TIME ZONE 'UTC';
 expires_at timestamp;
 slot_start timestamp;
BEGIN
 IF NEW.status NOT IN ('pending_deposit','pending_verification','confirmed','cancelled') OR
    NEW."tierHours" < 1 OR NEW."startTime" !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
   RAISE EXCEPTION 'Invalid booking capacity fields' USING ERRCODE = '23514';
 END IF;
 IF NEW.status = 'cancelled' THEN
   DELETE FROM public."BookingCapacityGuard" WHERE "bookingId" = NEW.id;
   RETURN NEW;
 END IF;
 IF NEW.status = 'pending_deposit' THEN
   expires_at := NEW."createdAt" + interval '2 hours';
   IF expires_at <= checked_at THEN
     DELETE FROM public."BookingCapacityGuard" WHERE "bookingId" = NEW.id;
     RETURN NEW;
   END IF;
 END IF;
 slot_start := NEW.date::date + NEW."startTime"::time;
 INSERT INTO public."BookingCapacityGuard" ("bookingId","slot","activeWindow")
 VALUES (NEW.id, tsrange(slot_start, slot_start + make_interval(hours => NEW."tierHours"), '[)'),
   tsrange(checked_at, expires_at, '[)'))
 ON CONFLICT ("bookingId") DO UPDATE SET "slot" = EXCLUDED."slot", "activeWindow" = EXCLUDED."activeWindow";
 RETURN NEW;
END
$fn$;

REVOKE ALL ON FUNCTION public.vock_sync_booking_capacity() FROM PUBLIC, vock_staging_runtime;

CREATE TRIGGER vock_booking_capacity_guard AFTER INSERT OR UPDATE OF date, "startTime", "tierHours", status, "createdAt" ON public."Booking" FOR EACH ROW EXECUTE FUNCTION public.vock_sync_booking_capacity();

ALTER TABLE public."Booking" ENABLE ALWAYS TRIGGER vock_booking_capacity_guard;

WITH t AS (SELECT clock_timestamp() AT TIME ZONE 'UTC' AS checked_at)
INSERT INTO public."BookingCapacityGuard" ("bookingId","slot","activeWindow")
SELECT b.id, tsrange(b.date::date + b."startTime"::time,b.date::date + b."startTime"::time + make_interval(hours => b."tierHours"), '[)'),
tsrange(t.checked_at, CASE WHEN b.status='pending_deposit' THEN b."createdAt" + interval '2 hours' ELSE NULL END,'[)')
FROM public."Booking" b CROSS JOIN t WHERE b.status IN ('confirmed','pending_verification') OR
(b.status='pending_deposit' AND b."createdAt"+interval '2 hours'>t.checked_at);
COMMIT;
