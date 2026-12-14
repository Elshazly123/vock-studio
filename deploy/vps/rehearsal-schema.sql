-- Synthetic rehearsal ONLY. Derived from reviewed legacy baseline and release candidate.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
SET LOCAL search_path TO public,pg_catalog;
SET LOCAL TIME ZONE 'UTC';
SELECT pg_advisory_xact_lock(917245823);
DO $rehearsal$ BEGIN
 IF current_database()<>'vock_vps_rehearsal' OR current_user<>'vock_rehearsal_owner' OR session_user<>'vock_rehearsal_owner' OR inet_server_addr() IS NOT NULL OR nullif(current_setting('neon.branch_id',true),'') IS NOT NULL THEN RAISE EXCEPTION 'Local rehearsal only via Unix socket'; END IF;
 IF EXISTS (SELECT 1 FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p','v','m','S','f')) THEN RAISE EXCEPTION 'Nonempty rehearsal schema; stop without changes'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='vock_rehearsal_runtime' AND rolcanlogin AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR rolreplication)) THEN RAISE EXCEPTION 'Missing restricted runtime role'; END IF;
END $rehearsal$;
-- CreateTable
CREATE TABLE "Set" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "address" TEXT NOT NULL DEFAULT '18 شارع عزت سلامة، مدينة نصر، القاهرة',
    "description" TEXT NOT NULL,
    "amenities" TEXT NOT NULL,
    "images" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL DEFAULT '',
    "tagEn" TEXT NOT NULL DEFAULT '',
    "descriptionEn" TEXT NOT NULL DEFAULT '',
    "amenitiesEn" TEXT NOT NULL DEFAULT '[]',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Set_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PricingCategory" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "includes" TEXT NOT NULL,
    "labelEn" TEXT NOT NULL DEFAULT '',
    "includesEn" TEXT NOT NULL DEFAULT '[]',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "PricingCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PricingTier" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "hours" INTEGER NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "original" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "PricingTier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Booking" (
    "id" TEXT NOT NULL,
    "setId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "tierHours" INTEGER NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "customerEmail" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "startTime" TEXT NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "depositAmount" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending_deposit',
    "paymentProofUrl" TEXT,
    "couponCode" TEXT,
    "discountAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Booking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamMember" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "isOwner" BOOLEAN NOT NULL DEFAULT false,
    "canBookings" BOOLEAN NOT NULL DEFAULT true,
    "canSets" BOOLEAN NOT NULL DEFAULT false,
    "canPricing" BOOLEAN NOT NULL DEFAULT false,
    "canTeam" BOOLEAN NOT NULL DEFAULT false,
    "canSettings" BOOLEAN NOT NULL DEFAULT false,
    "failedAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BlockedSlot" (
    "id" TEXT NOT NULL,
    "setId" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BlockedSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteSettings" (
    "id" TEXT NOT NULL DEFAULT 'main',
    "whatsappNumber" TEXT NOT NULL DEFAULT '201036263424',
    "address" TEXT NOT NULL DEFAULT '18 شارع عزت سلامة، مدينة نصر، القاهرة',
    "transferNumber" TEXT NOT NULL DEFAULT '01005523731',
    "instagramUrl" TEXT,
    "facebookUrl" TEXT,
    "tiktokUrl" TEXT,
    "instagramPosts" TEXT NOT NULL DEFAULT '[]',
    "heroImages" TEXT NOT NULL DEFAULT '[]',
    "heroVideoUrl" TEXT,

    CONSTRAINT "SiteSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Coupon" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "usageLimit" INTEGER,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Coupon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WaitlistEntry" (
    "id" TEXT NOT NULL,
    "setId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "notified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WaitlistEntry_pkey" PRIMARY KEY ("id")
);


CREATE UNIQUE INDEX "Set_slug_key" ON "Set"("slug");
CREATE UNIQUE INDEX "PricingCategory_key_key" ON "PricingCategory"("key");
CREATE UNIQUE INDEX "PricingTier_categoryId_hours_key" ON "PricingTier"("categoryId", "hours");
CREATE INDEX "Booking_setId_date_idx" ON "Booking"("setId", "date");
CREATE UNIQUE INDEX "TeamMember_username_key" ON "TeamMember"("username");
CREATE INDEX "BlockedSlot_setId_date_idx" ON "BlockedSlot"("setId", "date");
CREATE UNIQUE INDEX "Coupon_code_key" ON "Coupon"("code");
CREATE INDEX "WaitlistEntry_setId_date_idx" ON "WaitlistEntry"("setId", "date");
ALTER TABLE "PricingTier" ADD CONSTRAINT "PricingTier_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "PricingCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_setId_fkey" FOREIGN KEY ("setId") REFERENCES "Set"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "PricingCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
INSERT INTO public."SiteSettings"("id","whatsappNumber","address","transferNumber") VALUES ('main','','VOCK LOCAL QA ONLY','TEST - DO NOT TRANSFER');
SET LOCAL lock_timeout='5s';

SET LOCAL statement_timeout='60s';

SET LOCAL search_path TO public,pg_catalog;

SET LOCAL TIME ZONE 'UTC';

LOCK TABLE public."BlockedSlot",public."Booking",public."Coupon",public."PricingCategory",public."PricingTier",public."Set",public."SiteSettings",public."TeamMember",public."WaitlistEntry" IN SHARE ROW EXCLUSIVE MODE;

DO $baseline$ BEGIN IF (SELECT count(*) FROM pg_tables WHERE schemaname='public')<>9 OR (SELECT count(*) FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped)<>90 THEN RAISE EXCEPTION 'Legacy baseline differs'; END IF; END $baseline$;

CREATE TABLE public."AccountAudit" (id text NOT NULL, event text NOT NULL, "actorId" text, "memberId" text, "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL);

CREATE TABLE public."AccountBackupCode" (id text NOT NULL, digest text NOT NULL, "memberId" text NOT NULL, "usedAt" timestamp(3) without time zone, "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL);

CREATE TABLE public."AccountRateLimit" (id text NOT NULL, hits integer DEFAULT 1 NOT NULL, "expiresAt" timestamp(3) without time zone NOT NULL);

CREATE TABLE public."AccountToken" (id text NOT NULL, digest text NOT NULL, purpose text NOT NULL, email text, "memberId" text NOT NULL, version integer NOT NULL, "expiresAt" timestamp(3) without time zone NOT NULL, "usedAt" timestamp(3) without time zone, "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL);

CREATE TABLE public."BookingAudit" (id text NOT NULL, "bookingId" text NOT NULL, "actorId" text, event text NOT NULL, "previousStatus" text, "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL, details jsonb);

CREATE TABLE public."BookingCapacityGuard" ("bookingId" text NOT NULL, slot tsrange NOT NULL, "activeWindow" tsrange NOT NULL);

CREATE TABLE public."BookingPayment" (id text NOT NULL, "bookingId" text NOT NULL, kind text NOT NULL, "amountCents" integer NOT NULL, "actorId" text NOT NULL, method text NOT NULL, reason text NOT NULL, "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL);

CREATE TABLE public."DepositPolicy" (id text NOT NULL, "standardPercent" integer DEFAULT 20 NOT NULL, "lowLocationPercent" integer DEFAULT 50 NOT NULL, "locationThreshold" double precision DEFAULT 1000 NOT NULL, "minimumAmount" double precision DEFAULT 0 NOT NULL, "updatedAt" timestamp(3) without time zone DEFAULT (clock_timestamp() AT TIME ZONE 'UTC'::text) NOT NULL, "cancellationHours" integer DEFAULT 24 NOT NULL);

CREATE TABLE public."HoursEntry" (id text NOT NULL, "walletId" text NOT NULL, "bookingId" text, kind text NOT NULL, hours integer NOT NULL, "actorId" text NOT NULL, "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL);

CREATE TABLE public."HoursWallet" (id text NOT NULL, "customerName" text NOT NULL, "customerPhone" text NOT NULL, "customerEmail" text NOT NULL, "totalHours" integer NOT NULL, "remainingHours" integer NOT NULL, "paidAmount" double precision NOT NULL, "expiresAt" timestamp(3) without time zone NOT NULL, "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL, "createdBy" text NOT NULL);

CREATE TABLE public."PortfolioAsset" (id text NOT NULL, "projectId" text NOT NULL, pathname text NOT NULL, kind text NOT NULL, mime text NOT NULL, "expectedBytes" integer NOT NULL, "readyAt" timestamp(3) without time zone, "deletingAt" timestamp(3) without time zone, "uploadExpiresAt" timestamp(3) without time zone NOT NULL, "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL, "createdBy" text NOT NULL);

CREATE TABLE public."PortfolioCategory" (id text NOT NULL, slug text NOT NULL, "nameEn" text NOT NULL, "nameAr" text NOT NULL, "position" integer DEFAULT 0 NOT NULL);

CREATE TABLE public."PortfolioProject" (id text NOT NULL, slug text NOT NULL, "titleEn" text NOT NULL, "titleAr" text NOT NULL, client text DEFAULT ''::text NOT NULL, "descriptionEn" text DEFAULT ''::text NOT NULL, "descriptionAr" text DEFAULT ''::text NOT NULL, "serviceEn" text DEFAULT ''::text NOT NULL, "serviceAr" text DEFAULT ''::text NOT NULL, orientation text DEFAULT 'landscape'::text NOT NULL, "videoUrl" text, cover bytea, "coverVersion" integer DEFAULT 0 NOT NULL, featured boolean DEFAULT false NOT NULL, "publishedAt" timestamp(3) without time zone, "position" integer DEFAULT 0 NOT NULL, "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL, "updatedAt" timestamp(3) without time zone NOT NULL, "categoryId" text NOT NULL, "hiddenFromHome" boolean DEFAULT false NOT NULL);

CREATE TABLE public."PortfolioSettings" (id text DEFAULT 'main'::text NOT NULL, "showreelId" text);

CREATE TABLE public."PublicRateLimit" (id text NOT NULL, hits integer NOT NULL, "expiresAt" timestamp(3) without time zone NOT NULL);

ALTER TABLE public."Booking" ADD COLUMN "requestKey" text;

ALTER TABLE public."Booking" ADD COLUMN "cancellationHours" integer DEFAULT 24 NOT NULL;

ALTER TABLE public."TeamMember" ADD COLUMN "canPortfolio" boolean DEFAULT false NOT NULL;

ALTER TABLE public."TeamMember" ADD COLUMN "mustChangePassword" boolean DEFAULT false NOT NULL;

ALTER TABLE public."TeamMember" ADD COLUMN "recoveryEmail" text;

ALTER TABLE public."TeamMember" ADD COLUMN "sessionVersion" integer DEFAULT 0 NOT NULL;

ALTER TABLE "AccountAudit" ADD CONSTRAINT "AccountAudit_pkey" PRIMARY KEY (id);

ALTER TABLE "AccountBackupCode" ADD CONSTRAINT "AccountBackupCode_pkey" PRIMARY KEY (id);

ALTER TABLE "AccountRateLimit" ADD CONSTRAINT "AccountRateLimit_pkey" PRIMARY KEY (id);

ALTER TABLE "AccountToken" ADD CONSTRAINT "AccountToken_pkey" PRIMARY KEY (id);

ALTER TABLE "BookingAudit" ADD CONSTRAINT "BookingAudit_pkey" PRIMARY KEY (id);

ALTER TABLE "BookingCapacityGuard" ADD CONSTRAINT "BookingCapacityGuard_no_overlap" EXCLUDE USING gist (slot WITH &&, "activeWindow" WITH &&);

ALTER TABLE "BookingCapacityGuard" ADD CONSTRAINT "BookingCapacityGuard_pkey" PRIMARY KEY ("bookingId");

ALTER TABLE "BookingPayment" ADD CONSTRAINT "BookingPayment_amountCents_check" CHECK ((("amountCents" > 0) AND ("amountCents" <= 100000000)));

ALTER TABLE "BookingPayment" ADD CONSTRAINT "BookingPayment_kind_check" CHECK ((kind = ANY (ARRAY['payment'::text, 'refund'::text])));

ALTER TABLE "BookingPayment" ADD CONSTRAINT "BookingPayment_method_check" CHECK ((method = ANY (ARRAY['cash'::text, 'transfer'::text, 'other'::text])));

ALTER TABLE "BookingPayment" ADD CONSTRAINT "BookingPayment_pkey" PRIMARY KEY (id);

ALTER TABLE "BookingPayment" ADD CONSTRAINT "BookingPayment_reason_check" CHECK (((length(reason) >= 2) AND (length(reason) <= 500)));

ALTER TABLE "Booking" ADD CONSTRAINT "Booking_cancellationHours_check" CHECK ((("cancellationHours" >= 0) AND ("cancellationHours" <= 168)));

ALTER TABLE "DepositPolicy" ADD CONSTRAINT "DepositPolicy_cancellationHours_check" CHECK ((("cancellationHours" >= 0) AND ("cancellationHours" <= 168)));

ALTER TABLE "DepositPolicy" ADD CONSTRAINT "DepositPolicy_check" CHECK (((("lowLocationPercent" >= 1) AND ("lowLocationPercent" <= 100)) AND ("lowLocationPercent" >= "standardPercent")));

ALTER TABLE "DepositPolicy" ADD CONSTRAINT "DepositPolicy_id_check" CHECK ((id = 'main'::text));

ALTER TABLE "DepositPolicy" ADD CONSTRAINT "DepositPolicy_locationThreshold_check" CHECK ((("locationThreshold" >= (0)::double precision) AND ("locationThreshold" <= (1000000)::double precision)));

ALTER TABLE "DepositPolicy" ADD CONSTRAINT "DepositPolicy_minimumAmount_check" CHECK ((("minimumAmount" >= (0)::double precision) AND ("minimumAmount" <= (1000000)::double precision)));

ALTER TABLE "DepositPolicy" ADD CONSTRAINT "DepositPolicy_pkey" PRIMARY KEY (id);

ALTER TABLE "DepositPolicy" ADD CONSTRAINT "DepositPolicy_standardPercent_check" CHECK ((("standardPercent" >= 1) AND ("standardPercent" <= 100)));

ALTER TABLE "HoursEntry" ADD CONSTRAINT "HoursEntry_hours_check" CHECK ((hours > 0));

ALTER TABLE "HoursEntry" ADD CONSTRAINT "HoursEntry_kind_check" CHECK ((kind = ANY (ARRAY['purchase'::text, 'redeem'::text, 'restore'::text, 'adjust_debit'::text, 'adjust_credit'::text])));

ALTER TABLE "HoursEntry" ADD CONSTRAINT "HoursEntry_pkey" PRIMARY KEY (id);

ALTER TABLE "HoursWallet" ADD CONSTRAINT "HoursWallet_check" CHECK ((("remainingHours" >= 0) AND ("remainingHours" <= "totalHours")));

ALTER TABLE "HoursWallet" ADD CONSTRAINT "HoursWallet_paidAmount_check" CHECK (("paidAmount" > (0)::double precision));

ALTER TABLE "HoursWallet" ADD CONSTRAINT "HoursWallet_pkey" PRIMARY KEY (id);

ALTER TABLE "HoursWallet" ADD CONSTRAINT "HoursWallet_totalHours_check" CHECK (("totalHours" > 0));

ALTER TABLE "PortfolioAsset" ADD CONSTRAINT "PortfolioAsset_expectedBytes_check" CHECK ((("expectedBytes" > 0) AND ("expectedBytes" <= 104857600)));

ALTER TABLE "PortfolioAsset" ADD CONSTRAINT "PortfolioAsset_kind_check" CHECK ((kind = ANY (ARRAY['video'::text, 'image'::text])));

ALTER TABLE "PortfolioAsset" ADD CONSTRAINT "PortfolioAsset_mime_check" CHECK ((mime = ANY (ARRAY['video/mp4'::text, 'video/webm'::text, 'image/jpeg'::text, 'image/png'::text, 'image/webp'::text])));

ALTER TABLE "PortfolioAsset" ADD CONSTRAINT "PortfolioAsset_pathname_key" UNIQUE (pathname);

ALTER TABLE "PortfolioAsset" ADD CONSTRAINT "PortfolioAsset_pkey" PRIMARY KEY (id);

ALTER TABLE "PortfolioCategory" ADD CONSTRAINT "PortfolioCategory_pkey" PRIMARY KEY (id);

ALTER TABLE "PortfolioProject" ADD CONSTRAINT "PortfolioProject_pkey" PRIMARY KEY (id);

ALTER TABLE "PortfolioSettings" ADD CONSTRAINT "PortfolioSettings_pkey" PRIMARY KEY (id);

ALTER TABLE "PublicRateLimit" ADD CONSTRAINT "PublicRateLimit_hits_check" CHECK ((hits > 0));

ALTER TABLE "PublicRateLimit" ADD CONSTRAINT "PublicRateLimit_pkey" PRIMARY KEY (id);

CREATE INDEX "AccountAudit_createdAt_idx" ON public."AccountAudit" USING btree ("createdAt");

CREATE INDEX "AccountAudit_memberId_createdAt_idx" ON public."AccountAudit" USING btree ("memberId", "createdAt");

CREATE UNIQUE INDEX "AccountBackupCode_digest_key" ON public."AccountBackupCode" USING btree (digest);

CREATE INDEX "AccountBackupCode_memberId_idx" ON public."AccountBackupCode" USING btree ("memberId");

CREATE INDEX "AccountRateLimit_expiresAt_idx" ON public."AccountRateLimit" USING btree ("expiresAt");

CREATE UNIQUE INDEX "AccountToken_digest_key" ON public."AccountToken" USING btree (digest);

CREATE INDEX "AccountToken_expiresAt_idx" ON public."AccountToken" USING btree ("expiresAt");

CREATE INDEX "AccountToken_memberId_purpose_idx" ON public."AccountToken" USING btree ("memberId", purpose);

CREATE INDEX "BookingAudit_bookingId_createdAt_idx" ON public."BookingAudit" USING btree ("bookingId", "createdAt");

CREATE INDEX "BookingPayment_bookingId_createdAt_idx" ON public."BookingPayment" USING btree ("bookingId", "createdAt");

CREATE INDEX "Booking_couponCode_status_createdAt_idx" ON public."Booking" USING btree ("couponCode", status, "createdAt");

CREATE INDEX "Booking_customerEmail_status_createdAt_idx" ON public."Booking" USING btree ("customerEmail", status, "createdAt");

CREATE INDEX "Booking_customerPhone_status_createdAt_idx" ON public."Booking" USING btree ("customerPhone", status, "createdAt");

CREATE INDEX "Booking_date_status_idx" ON public."Booking" USING btree (date, status);

CREATE UNIQUE INDEX "Booking_requestKey_key" ON public."Booking" USING btree ("requestKey");

CREATE INDEX "Booking_status_date_idx" ON public."Booking" USING btree (status, date);

CREATE INDEX "HoursEntry_bookingId_kind_idx" ON public."HoursEntry" USING btree ("bookingId", kind);

CREATE UNIQUE INDEX "HoursEntry_single_redeem_restore" ON public."HoursEntry" USING btree ("bookingId", kind) WHERE (kind = ANY (ARRAY['redeem'::text, 'restore'::text]));

CREATE INDEX "HoursEntry_walletId_createdAt_idx" ON public."HoursEntry" USING btree ("walletId", "createdAt");

CREATE INDEX "HoursWallet_customerPhone_idx" ON public."HoursWallet" USING btree ("customerPhone");

CREATE INDEX "HoursWallet_expiresAt_idx" ON public."HoursWallet" USING btree ("expiresAt");

CREATE INDEX "PortfolioAsset_projectId_createdAt_idx" ON public."PortfolioAsset" USING btree ("projectId", "createdAt");

CREATE UNIQUE INDEX "PortfolioCategory_slug_key" ON public."PortfolioCategory" USING btree (slug);

CREATE INDEX "PortfolioProject_categoryId_idx" ON public."PortfolioProject" USING btree ("categoryId");

CREATE INDEX "PortfolioProject_position_id_idx" ON public."PortfolioProject" USING btree ("position", id);

CREATE UNIQUE INDEX "PortfolioProject_slug_key" ON public."PortfolioProject" USING btree (slug);

CREATE INDEX "PublicRateLimit_expiresAt_idx" ON public."PublicRateLimit" USING btree ("expiresAt");

CREATE UNIQUE INDEX "TeamMember_recoveryEmail_key" ON public."TeamMember" USING btree ("recoveryEmail");

ALTER TABLE "AccountBackupCode" ADD CONSTRAINT "AccountBackupCode_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "TeamMember"(id) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE "AccountToken" ADD CONSTRAINT "AccountToken_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "TeamMember"(id) ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE "BookingCapacityGuard" ADD CONSTRAINT "BookingCapacityGuard_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"(id) ON DELETE CASCADE;

ALTER TABLE "BookingPayment" ADD CONSTRAINT "BookingPayment_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"(id) ON DELETE RESTRICT;

ALTER TABLE "HoursEntry" ADD CONSTRAINT "HoursEntry_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"(id);

ALTER TABLE "HoursEntry" ADD CONSTRAINT "HoursEntry_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "HoursWallet"(id);

ALTER TABLE "PortfolioAsset" ADD CONSTRAINT "PortfolioAsset_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "PortfolioProject"(id) ON DELETE RESTRICT;

ALTER TABLE "PortfolioProject" ADD CONSTRAINT "PortfolioProject_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "PortfolioCategory"(id) ON UPDATE CASCADE ON DELETE RESTRICT;

ALTER TABLE "PortfolioSettings" ADD CONSTRAINT "PortfolioSettings_showreelId_fkey" FOREIGN KEY ("showreelId") REFERENCES "PortfolioProject"(id) ON UPDATE CASCADE ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.vock_sync_booking_capacity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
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
$function$;

REVOKE ALL ON FUNCTION public.vock_sync_booking_capacity() FROM PUBLIC,vock_rehearsal_runtime;

CREATE TRIGGER vock_booking_capacity_guard AFTER INSERT OR UPDATE OF date, "startTime", "tierHours", status, "createdAt" ON public."Booking" FOR EACH ROW EXECUTE FUNCTION vock_sync_booking_capacity();

ALTER TABLE public."Booking" ENABLE ALWAYS TRIGGER "vock_booking_capacity_guard";

WITH t AS (SELECT clock_timestamp() AT TIME ZONE 'UTC' AS checked_at)
INSERT INTO public."BookingCapacityGuard" ("bookingId","slot","activeWindow")
SELECT b.id, tsrange(b.date::date + b."startTime"::time,b.date::date + b."startTime"::time + make_interval(hours => b."tierHours"), '[)'),
tsrange(t.checked_at, CASE WHEN b.status='pending_deposit' THEN b."createdAt" + interval '2 hours' ELSE NULL END,'[)')
FROM public."Booking" b CROSS JOIN t WHERE b.status IN ('confirmed','pending_verification') OR (b.status='pending_deposit' AND b."createdAt"+interval '2 hours'>t.checked_at);

INSERT INTO public."DepositPolicy"(id) VALUES ('main');

INSERT INTO public."PortfolioCategory" ("id","slug","nameEn","nameAr","position") VALUES ('portfolio-commercial','commercial','Commercial Videos','فيديوهات تجارية',0),('portfolio-reels','reels','Reels','ريلز',1),('portfolio-podcast','podcast','Podcasts','بودكاست',2),('portfolio-photography','photography','Photography','تصوير فوتوغرافي',3);

GRANT CONNECT ON DATABASE vock_vps_rehearsal TO vock_rehearsal_runtime;

GRANT USAGE ON SCHEMA public TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."AccountAudit" FROM vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."AccountAudit" FROM PUBLIC;

GRANT INSERT ON TABLE public."AccountAudit" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."AccountBackupCode" FROM vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."AccountBackupCode" FROM PUBLIC;

GRANT SELECT,INSERT,UPDATE ON TABLE public."AccountBackupCode" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."AccountRateLimit" FROM vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."AccountRateLimit" FROM PUBLIC;

GRANT SELECT,INSERT,UPDATE ON TABLE public."AccountRateLimit" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."AccountToken" FROM vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."AccountToken" FROM PUBLIC;

GRANT SELECT,INSERT,UPDATE ON TABLE public."AccountToken" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."BlockedSlot" FROM vock_rehearsal_runtime;

GRANT SELECT,INSERT,DELETE ON TABLE public."BlockedSlot" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."Booking" FROM vock_rehearsal_runtime;

GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public."Booking" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."BookingAudit" FROM vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."BookingAudit" FROM PUBLIC;

GRANT SELECT,INSERT ON TABLE public."BookingAudit" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."BookingCapacityGuard" FROM vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."BookingCapacityGuard" FROM PUBLIC;

REVOKE ALL ON TABLE public."BookingPayment" FROM vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."BookingPayment" FROM PUBLIC;

GRANT SELECT,INSERT ON TABLE public."BookingPayment" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."Coupon" FROM vock_rehearsal_runtime;

GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public."Coupon" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."DepositPolicy" FROM vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."DepositPolicy" FROM PUBLIC;

GRANT SELECT,INSERT,UPDATE ON TABLE public."DepositPolicy" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."HoursEntry" FROM vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."HoursEntry" FROM PUBLIC;

GRANT SELECT,INSERT ON TABLE public."HoursEntry" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."HoursWallet" FROM vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."HoursWallet" FROM PUBLIC;

GRANT SELECT,INSERT,UPDATE ON TABLE public."HoursWallet" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."PortfolioAsset" FROM vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."PortfolioAsset" FROM PUBLIC;

GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public."PortfolioAsset" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."PortfolioCategory" FROM vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."PortfolioCategory" FROM PUBLIC;

GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public."PortfolioCategory" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."PortfolioProject" FROM vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."PortfolioProject" FROM PUBLIC;

GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public."PortfolioProject" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."PortfolioSettings" FROM vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."PortfolioSettings" FROM PUBLIC;

GRANT SELECT,INSERT,UPDATE ON TABLE public."PortfolioSettings" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."PricingCategory" FROM vock_rehearsal_runtime;

GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public."PricingCategory" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."PricingTier" FROM vock_rehearsal_runtime;

GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public."PricingTier" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."PublicRateLimit" FROM vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."PublicRateLimit" FROM PUBLIC;

GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public."PublicRateLimit" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."Set" FROM vock_rehearsal_runtime;

GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public."Set" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."SiteSettings" FROM vock_rehearsal_runtime;

GRANT SELECT,INSERT,UPDATE ON TABLE public."SiteSettings" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."TeamMember" FROM vock_rehearsal_runtime;

GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public."TeamMember" TO vock_rehearsal_runtime;

REVOKE ALL ON TABLE public."WaitlistEntry" FROM vock_rehearsal_runtime;

GRANT SELECT,INSERT,DELETE ON TABLE public."WaitlistEntry" TO vock_rehearsal_runtime;

GRANT SELECT (id) ON public."AccountAudit" TO vock_rehearsal_runtime;

CREATE TABLE public."ConversionVisit" (
 id text PRIMARY KEY CHECK (id ~ '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12} OR (SELECT count(*) FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped)<>208 THEN RAISE EXCEPTION 'Release schema incomplete'; END IF; END $final$;

INSERT INTO public."Set"("id","slug","name","tag","address","description","amenities","images","nameEn","updatedAt") VALUES ('qa-set-a','qa-set-a','سيت تجريبي أ','QA','LOCAL QA','TEST ONLY','[]','[]','Test Set A',CURRENT_TIMESTAMP),('qa-set-b','qa-set-b','سيت تجريبي ب','QA','LOCAL QA','TEST ONLY','[]','[]','Test Set B',CURRENT_TIMESTAMP);
INSERT INTO public."PricingCategory"("id","key","label","includes","labelEn") VALUES ('qa-location','location','لوكيشن تجريبي','[]','Test location');
INSERT INTO public."PricingTier"("id","categoryId","hours","price","original") VALUES ('qa-hour','qa-location',1,400,400),('qa-two-hours','qa-location',2,750,750),('qa-package','qa-location',20,6000,8000);
COMMIT;
),
 source text NOT NULL CHECK (source IN ('facebook','instagram','google','tiktok','whatsapp','direct','other')),
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "sawPortfolio" boolean NOT NULL DEFAULT false,
 "openedBooking" boolean NOT NULL DEFAULT false
);
CREATE INDEX "ConversionVisit_createdAt_idx" ON public."ConversionVisit"("createdAt");
CREATE TABLE public."ConversionBooking" (
 "bookingId" text PRIMARY KEY,
 "visitId" text NOT NULL REFERENCES public."ConversionVisit"(id) ON DELETE CASCADE
);
CREATE INDEX "ConversionBooking_visitId_idx" ON public."ConversionBooking"("visitId");
REVOKE ALL ON public."ConversionVisit",public."ConversionBooking" FROM PUBLIC,vock_rehearsal_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON public."ConversionVisit" TO vock_rehearsal_runtime;
GRANT SELECT,INSERT ON public."ConversionBooking" TO vock_rehearsal_runtime;

DO $final$ BEGIN IF (SELECT count(*) FROM pg_tables WHERE schemaname='public')<>26 OR (SELECT count(*) FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped)<>201 THEN RAISE EXCEPTION 'Release schema incomplete'; END IF; END $final$;

INSERT INTO public."Set"("id","slug","name","tag","address","description","amenities","images","nameEn","updatedAt") VALUES ('qa-set-a','qa-set-a','سيت تجريبي أ','QA','LOCAL QA','TEST ONLY','[]','[]','Test Set A',CURRENT_TIMESTAMP),('qa-set-b','qa-set-b','سيت تجريبي ب','QA','LOCAL QA','TEST ONLY','[]','[]','Test Set B',CURRENT_TIMESTAMP);
INSERT INTO public."PricingCategory"("id","key","label","includes","labelEn") VALUES ('qa-location','location','لوكيشن تجريبي','[]','Test location');
INSERT INTO public."PricingTier"("id","categoryId","hours","price","original") VALUES ('qa-hour','qa-location',1,400,400),('qa-two-hours','qa-location',2,750,750),('qa-package','qa-location',20,6000,8000);
COMMIT;
