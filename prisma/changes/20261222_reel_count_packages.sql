-- Additive migration; no existing package, booking, price or payment is changed.
CREATE TABLE IF NOT EXISTS public."ReelCountOffer" (
 "id" TEXT PRIMARY KEY,
 "name" TEXT NOT NULL,
 "reelCount" INTEGER NOT NULL CHECK ("reelCount" BETWEEN 1 AND 1000),
 "sessionHours" INTEGER CHECK ("sessionHours" BETWEEN 1 AND 24),
 "price" DOUBLE PRECISION NOT NULL CHECK ("price" > 0 AND "price" <= 1000000),
 "active" BOOLEAN NOT NULL DEFAULT true,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "ReelCountOffer_active_reelCount_idx" ON public."ReelCountOffer" ("active","reelCount");
