-- Preserve snapshots independently of future changes to package templates.
ALTER TABLE public."Booking" ADD COLUMN IF NOT EXISTS "reelCount" INTEGER CHECK ("reelCount" BETWEEN 1 AND 1000);
ALTER TABLE public."Booking" ADD COLUMN IF NOT EXISTS "reelPackageName" TEXT;
