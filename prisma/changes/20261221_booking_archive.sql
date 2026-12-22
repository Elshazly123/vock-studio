-- Additive migration: archiving does not change status, money, capacity, or linked records.
BEGIN;
ALTER TABLE public."Booking" ADD COLUMN "archivedAt" timestamp(3);
ALTER TABLE public."Booking" ADD CONSTRAINT "Booking_archive_cancelled_only" CHECK ("archivedAt" IS NULL OR status='cancelled');
COMMIT;
