-- Additive, backwards compatible. Existing records have no inferred consent.
ALTER TABLE public."Booking" ADD COLUMN IF NOT EXISTS "whatsappConsentAt" TIMESTAMP(3);
ALTER TABLE public."Booking" ADD COLUMN IF NOT EXISTS "whatsappConsentSource" TEXT;
ALTER TABLE public."InternalHoursOffer" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);
ALTER TABLE public."ReelCountOffer" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);
ALTER TABLE public."Quotation" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);
