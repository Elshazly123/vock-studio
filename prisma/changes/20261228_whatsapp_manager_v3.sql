-- Additive only. Old consents cannot be inferred; existing message history remains unchanged.
ALTER TABLE public."Booking" ADD COLUMN IF NOT EXISTS "whatsappConsentPhone" TEXT;
ALTER TABLE public."WhatsAppMessage" ADD COLUMN IF NOT EXISTS "retryOf" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "WhatsAppMessage_retryOf_key" ON public."WhatsAppMessage" ("retryOf");
CREATE INDEX IF NOT EXISTS "WhatsAppMessage_kind_sourceId_createdAt_idx" ON public."WhatsAppMessage" ("kind","sourceId","createdAt");
CREATE TABLE IF NOT EXISTS public."WhatsAppControl" (
 "id" TEXT NOT NULL PRIMARY KEY,
 "paused" BOOLEAN NOT NULL DEFAULT TRUE,
 "automatic" BOOLEAN NOT NULL DEFAULT FALSE,
 "manual" BOOLEAN NOT NULL DEFAULT FALSE,
 "staffManual" BOOLEAN NOT NULL DEFAULT FALSE,
 "monthlyLimitMicros" INTEGER NOT NULL DEFAULT 2000000 CHECK ("monthlyLimitMicros" BETWEEN 0 AND 2000000),
 "updatedBy" TEXT,
 "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK ("id"='main'), CHECK (NOT "staffManual" OR "manual")
);
INSERT INTO public."WhatsAppControl" ("id") VALUES ('main') ON CONFLICT ("id") DO NOTHING;
CREATE TABLE IF NOT EXISTS public."WhatsAppJob" (
 "bookingId" TEXT NOT NULL PRIMARY KEY,
 "actorId" TEXT NOT NULL,
 "recipient" TEXT,
 "state" TEXT NOT NULL CHECK ("state" IN ('queued','processing','submitted','review','skipped')),
 "reason" TEXT,
 "leaseId" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "WhatsAppJob_state_createdAt_idx" ON public."WhatsAppJob" ("state","createdAt");
