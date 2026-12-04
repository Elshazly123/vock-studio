BEGIN;
DO $g$ BEGIN IF current_database()<>'vock_staging' OR session_user<>'vock_staging_migrator' OR current_user<>'vock_staging_migrator' THEN RAISE EXCEPTION 'Staging only'; END IF; END $g$;
SET LOCAL lock_timeout='5s';
ALTER TABLE public."Booking" ADD COLUMN "cancellationHours" integer NOT NULL DEFAULT 24 CHECK ("cancellationHours" BETWEEN 0 AND 168);
COMMIT;
