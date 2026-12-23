-- Additive migration. Run on the verified staging DB before preview, then separately on production before release.
CREATE TABLE IF NOT EXISTS public."WhatsAppMessage" (
 "id" TEXT NOT NULL PRIMARY KEY, "dedupeKey" TEXT NOT NULL UNIQUE, "actorId" TEXT NOT NULL,
 "kind" TEXT NOT NULL, "sourceId" TEXT NOT NULL, "recipient" TEXT NOT NULL,
 "templateName" TEXT NOT NULL, "status" TEXT NOT NULL, "metaId" TEXT UNIQUE,
 "estimatedMicros" INT NOT NULL CHECK ("estimatedMicros">=3600 AND "estimatedMicros"<=2000000),
 "month" TEXT NOT NULL, "consentSource" TEXT NOT NULL, "errorCode" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "WhatsAppMessage_month_idx" ON public."WhatsAppMessage" ("month");
CREATE INDEX IF NOT EXISTS "WhatsAppMessage_actorId_createdAt_idx" ON public."WhatsAppMessage" ("actorId","createdAt");
CREATE TABLE IF NOT EXISTS public."WhatsAppOptOut" ("phone" TEXT NOT NULL PRIMARY KEY,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
