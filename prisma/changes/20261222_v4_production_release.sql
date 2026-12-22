-- VOCK production V4 release, 2026-12-22. Run once as database owner only after verified backup.
-- Additive schema: preserves existing bookings, payment totals, wallet balances, prices and portfolio data.
-- Rehearsed against isolated restored production branch and legacy wallet fixture; no staging records copied.
BEGIN;
DO $vock$ BEGIN IF current_setting('neon.branch_id',true) IS DISTINCT FROM 'br-muddy-scene-ax51a97t' OR current_database() <> 'neondb' THEN RAISE EXCEPTION 'Wrong VOCK production database'; END IF; END $vock$;

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '30s';

CREATE TABLE public."InternalHoursOffer" (
 id text PRIMARY KEY, name text NOT NULL, hours integer NOT NULL CHECK(hours BETWEEN 1 AND 1000),
 price double precision NOT NULL CHECK(price>0 AND price<=1000000), active boolean NOT NULL DEFAULT true,
 "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp NOT NULL
);

CREATE TABLE public."HoursWalletInfo" (
 "walletId" text PRIMARY KEY REFERENCES public."HoursWallet"(id) ON DELETE RESTRICT,
 label text NOT NULL, "renewedFromId" text, "codeHash" text UNIQUE,
 version integer NOT NULL DEFAULT 0 CHECK(version>=0), "updatedAt" timestamp NOT NULL
);

GRANT SELECT,INSERT,UPDATE ON public."InternalHoursOffer",public."HoursWalletInfo" TO vock_production_runtime;

ALTER TABLE public."HoursWallet" ADD COLUMN "serviceKey" text NOT NULL DEFAULT 'location' CHECK("serviceKey" IN ('location','reels','podcast'));

ALTER TABLE public."InternalHoursOffer" ADD COLUMN "serviceKey" text NOT NULL DEFAULT 'location' CHECK("serviceKey" IN ('location','reels','podcast'));

ALTER TABLE public."InternalHoursOffer" ADD COLUMN "validityDays" integer CHECK("validityDays" BETWEEN 1 AND 3650);

ALTER TABLE public."InternalHoursOffer" ADD CONSTRAINT "ProductionPackage_valid" CHECK("serviceKey"='location' OR (hours IN (10,15,20) AND "validityDays" IS NOT NULL));

CREATE UNIQUE INDEX "ProductionPackage_service_hours_unique" ON public."InternalHoursOffer" ("serviceKey",hours) WHERE "serviceKey" IN ('reels','podcast');

ALTER TABLE public."Quotation" ADD COLUMN "walletServiceKey" text, ADD COLUMN "walletHours" integer, ADD COLUMN "walletValidityDays" integer;

ALTER TABLE public."Quotation" ADD CONSTRAINT "Quotation_wallet_terms_check" CHECK (("walletServiceKey" IS NULL AND "walletHours" IS NULL AND "walletValidityDays" IS NULL) OR ("walletServiceKey" IS NOT NULL AND "walletServiceKey" IN ('reels','podcast') AND "walletHours" IS NOT NULL AND "walletHours" BETWEEN 21 AND 1000 AND "walletValidityDays" IS NOT NULL AND "walletValidityDays" BETWEEN 1 AND 3650));

ALTER TABLE public."HoursWalletInfo" ADD COLUMN "quoteId" text UNIQUE REFERENCES public."Quotation"(id) ON DELETE RESTRICT, ADD COLUMN state text NOT NULL DEFAULT 'active' CHECK(state IN ('active','frozen','closed')), ADD COLUMN "frozenAt" timestamp(3);

CREATE TABLE public."WalletPayment" (id text PRIMARY KEY, "walletId" text NOT NULL REFERENCES public."HoursWallet"(id) ON DELETE RESTRICT, kind text NOT NULL CHECK(kind IN ('payment','refund')), "amountCents" integer NOT NULL CHECK("amountCents">0), method text NOT NULL CHECK(method IN ('cash','instapay','bank_transfer','card','wallet','other','legacy')), reference text NOT NULL DEFAULT '', "actorId" text NOT NULL, reason text NOT NULL DEFAULT '', "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE INDEX "WalletPayment_walletId_createdAt_idx" ON public."WalletPayment" ("walletId","createdAt");

CREATE INDEX "WalletPayment_createdAt_idx" ON public."WalletPayment" ("createdAt");

CREATE UNIQUE INDEX "WalletPayment_one_initial_sale" ON public."WalletPayment" ("walletId") WHERE kind='payment';

CREATE TABLE public."WalletEvent" (id text PRIMARY KEY, "walletId" text NOT NULL REFERENCES public."HoursWallet"(id) ON DELETE RESTRICT, event text NOT NULL, "actorId" text NOT NULL, details jsonb NOT NULL, "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE INDEX "WalletEvent_walletId_createdAt_idx" ON public."WalletEvent" ("walletId","createdAt");

INSERT INTO public."HoursWalletInfo" ("walletId",label,version,"updatedAt") SELECT id,"totalHours"::text || ' ساعة',0,CURRENT_TIMESTAMP FROM public."HoursWallet" w WHERE NOT EXISTS (SELECT 1 FROM public."HoursWalletInfo" i WHERE i."walletId"=w.id);

INSERT INTO public."WalletPayment" (id,"walletId",kind,"amountCents",method,"actorId",reason,"createdAt") SELECT 'legacy-'||id,id,'payment',round("paidAmount"::numeric*100)::int,'legacy',"createdBy",'Historical paid package', "createdAt" FROM public."HoursWallet";

GRANT SELECT, INSERT ON public."WalletPayment",public."WalletEvent" TO vock_production_runtime;

ALTER TABLE public."Booking" ADD COLUMN "archivedAt" timestamp(3);

ALTER TABLE public."Booking" ADD CONSTRAINT "Booking_archive_cancelled_only" CHECK ("archivedAt" IS NULL OR status='cancelled');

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

ALTER TABLE public."Booking" ADD COLUMN IF NOT EXISTS "reelCount" INTEGER CHECK ("reelCount" BETWEEN 1 AND 1000);

ALTER TABLE public."Booking" ADD COLUMN IF NOT EXISTS "reelPackageName" TEXT;

GRANT SELECT, INSERT, UPDATE ON public."ReelCountOffer" TO vock_production_runtime;

DO $vock$ BEGIN
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['InternalHoursOffer','HoursWalletInfo','ReelCountOffer']) AS t(name) WHERE NOT (has_table_privilege('vock_production_runtime',format('public.%I',t.name),'SELECT') AND has_table_privilege('vock_production_runtime',format('public.%I',t.name),'INSERT') AND has_table_privilege('vock_production_runtime',format('public.%I',t.name),'UPDATE')) OR has_table_privilege('vock_production_runtime',format('public.%I',t.name),'DELETE,TRUNCATE,REFERENCES,TRIGGER')) THEN RAISE EXCEPTION 'Unsafe package grants'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['WalletPayment','WalletEvent']) AS t(name) WHERE NOT (has_table_privilege('vock_production_runtime',format('public.%I',t.name),'SELECT') AND has_table_privilege('vock_production_runtime',format('public.%I',t.name),'INSERT')) OR has_table_privilege('vock_production_runtime',format('public.%I',t.name),'UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) THEN RAISE EXCEPTION 'Unsafe wallet ledger grants'; END IF;
 IF EXISTS(SELECT 1 FROM public."HoursWallet" w LEFT JOIN public."HoursWalletInfo" i ON i."walletId"=w.id LEFT JOIN public."WalletPayment" p ON p."walletId"=w.id AND p.kind='payment' WHERE i."walletId" IS NULL OR p.id IS NULL OR p."amountCents"<>round(w."paidAmount"::numeric*100)::int) THEN RAISE EXCEPTION 'Wallet migration reconciliation failed'; END IF;
 END $vock$;
COMMIT;
