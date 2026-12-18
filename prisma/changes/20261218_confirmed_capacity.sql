BEGIN;
SET LOCAL lock_timeout = '4s';
LOCK TABLE public."Booking" IN SHARE ROW EXCLUSIVE MODE;
CREATE OR REPLACE FUNCTION public.vock_sync_booking_capacity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 checked_at timestamp := clock_timestamp() AT TIME ZONE 'UTC';
 slot_start timestamp;
BEGIN
 IF NEW.status NOT IN ('pending_deposit','pending_verification','confirmed','cancelled') OR
    NEW."tierHours" < 1 OR NEW."startTime" !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
   RAISE EXCEPTION 'Invalid booking capacity fields' USING ERRCODE = '23514';
 END IF;
 IF NEW.status <> 'confirmed' THEN
   DELETE FROM public."BookingCapacityGuard" WHERE "bookingId" = NEW.id;
   RETURN NEW;
 END IF;
 slot_start := NEW.date::date + NEW."startTime"::time;
 INSERT INTO public."BookingCapacityGuard" ("bookingId","slot","activeWindow")
 VALUES (NEW.id, tsrange(slot_start, slot_start + make_interval(hours => NEW."tierHours" + 1), '[)'),
   tsrange(checked_at, NULL, '[)'))
 ON CONFLICT ("bookingId") DO UPDATE SET "slot" = EXCLUDED."slot", "activeWindow" = EXCLUDED."activeWindow";
 RETURN NEW;
END
$function$
;
DELETE FROM public."BookingCapacityGuard" g USING public."Booking" b WHERE b.id=g."bookingId" AND b.status <> 'confirmed';
INSERT INTO public."BookingCapacityGuard" ("bookingId",slot,"activeWindow")
SELECT id,tsrange(date::date+"startTime"::time,date::date+"startTime"::time+make_interval(hours=>"tierHours"+1),'[)'),tsrange(clock_timestamp() AT TIME ZONE 'UTC',NULL,'[)')
FROM public."Booking" WHERE status='confirmed' AND date::date>=current_date-2
ON CONFLICT ("bookingId") DO UPDATE SET slot=EXCLUDED.slot,"activeWindow"=EXCLUDED."activeWindow";
COMMIT;
