-- NOT APPLIED. For separately approved production release after rehearsal, snapshot and verification.
BEGIN;
CREATE TABLE public."AiControl" (
id TEXT PRIMARY KEY CHECK (id='main'), "managerEnabled" BOOLEAN NOT NULL DEFAULT TRUE, "customerEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
"managerTopics" TEXT[] NOT NULL CHECK ("managerTopics" <@ ARRAY['overview','bookings','finance','quotations','editing','marketing','health']::text[] AND cardinality("managerTopics")<=7),
"customerTopics" TEXT[] NOT NULL CHECK ("customerTopics" <@ ARRAY['catalog','podcast','reels','location','photography','editing','booking','contact','policy']::text[] AND cardinality("customerTopics")<=9),
"modelMonthlyLimit" INTEGER NOT NULL DEFAULT 0 CHECK ("modelMonthlyLimit" BETWEEN 0 AND 300),
version INTEGER NOT NULL DEFAULT 0 CHECK(version>=0), "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedBy" TEXT);
INSERT INTO public."AiControl"(id,"managerTopics","customerTopics") VALUES ('main',ARRAY['overview','bookings','finance','quotations','editing','marketing','health'],ARRAY['catalog','podcast','reels','location','photography','editing','booking','contact','policy']);
CREATE TABLE public."AiUsageHour" (
hour TIMESTAMP(3) NOT NULL, audience TEXT NOT NULL CHECK (audience IN ('owner','customer')), topic TEXT NOT NULL CHECK(topic IN ('overview','bookings','finance','quotations','editing','marketing','health','catalog','podcast','reels','location','photography','booking','contact','policy')),
outcome TEXT NOT NULL CHECK(outcome IN ('local','ai','unavailable','disabled','model_reserved')), hits INTEGER NOT NULL DEFAULT 1 CHECK(hits>0),
PRIMARY KEY(hour,audience,topic,outcome));
CREATE TABLE public."AiApproval" (
id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('booking_review','price_review','collection_review','customer_followup')),
status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
"requestedBy" TEXT NOT NULL, "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "decidedBy" TEXT, "decidedAt" TIMESTAMP(3),
CHECK ((status='pending' AND "decidedBy" IS NULL AND "decidedAt" IS NULL) OR (status IN ('approved','rejected') AND "decidedBy" IS NOT NULL AND "decidedAt" IS NOT NULL)));
CREATE INDEX "AiApproval_status_requestedAt_idx" ON public."AiApproval"(status,"requestedAt");
REVOKE ALL ON public."AiControl",public."AiUsageHour",public."AiApproval" FROM PUBLIC;
REVOKE ALL ON public."AiControl",public."AiUsageHour",public."AiApproval" FROM vock_production_runtime;
GRANT SELECT ON public."AiControl" TO vock_production_runtime;
GRANT UPDATE ("managerEnabled","customerEnabled","managerTopics","customerTopics",version,"updatedAt","updatedBy") ON public."AiControl" TO vock_production_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON public."AiUsageHour" TO vock_production_runtime;
GRANT SELECT,INSERT ON public."AiApproval" TO vock_production_runtime;
GRANT UPDATE (status,"decidedBy","decidedAt") ON public."AiApproval" TO vock_production_runtime;
COMMIT;
