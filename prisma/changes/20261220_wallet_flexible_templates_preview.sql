-- Preview-only additive change. Old wallets and internal offers remain location credit.
BEGIN;
ALTER TABLE public."HoursWallet" ADD COLUMN "serviceKey" text NOT NULL DEFAULT 'location' CHECK("serviceKey" IN ('location','reels','podcast'));
ALTER TABLE public."InternalHoursOffer" ADD COLUMN "serviceKey" text NOT NULL DEFAULT 'location' CHECK("serviceKey" IN ('location','reels','podcast'));
ALTER TABLE public."InternalHoursOffer" ADD COLUMN "validityDays" integer CHECK("validityDays" BETWEEN 1 AND 3650);
ALTER TABLE public."InternalHoursOffer" ADD CONSTRAINT "ProductionPackage_valid" CHECK("serviceKey"='location' OR (hours IN (10,15,20) AND "validityDays" IS NOT NULL));
CREATE UNIQUE INDEX "ProductionPackage_service_hours_unique" ON public."InternalHoursOffer" ("serviceKey",hours) WHERE "serviceKey" IN ('reels','podcast');
COMMIT;
