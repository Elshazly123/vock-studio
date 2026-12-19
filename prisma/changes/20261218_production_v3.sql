-- Reviewed additive production migration. Apply ONLY after a fresh production backup.
-- Do not run on staging. No existing booking, account, price or media rows are modified.
BEGIN;
CREATE TABLE public."StudioLead" ("phone" text NOT NULL PRIMARY KEY, "owner" text NOT NULL, "source" text NOT NULL, "follow" text NOT NULL, "note" text NOT NULL, "version" integer NOT NULL);
CREATE TABLE public."StudioEdit" ("booking" text NOT NULL PRIMARY KEY, "editor" text NOT NULL, "reels" integer NOT NULL, "episodes" integer NOT NULL, "due" text NOT NULL, "stage" text NOT NULL, "version" integer NOT NULL,FOREIGN KEY (booking) REFERENCES public."Booking"(id) ON DELETE CASCADE);
CREATE TABLE public."StudioLink" ("project" text NOT NULL PRIMARY KEY, "location" text NOT NULL,FOREIGN KEY (project) REFERENCES public."PortfolioProject"(id) ON DELETE CASCADE, FOREIGN KEY (location) REFERENCES public."Set"(id) ON DELETE CASCADE);
CREATE TABLE public."StudioQuote" ("quote" text NOT NULL PRIMARY KEY, "booking" text NOT NULL UNIQUE,FOREIGN KEY (booking) REFERENCES public."Booking"(id),FOREIGN KEY (quote) REFERENCES public."Quotation"(id));
CREATE TABLE public."StudioShowcase" ("key" text NOT NULL PRIMARY KEY, "title" text NOT NULL, "body" text NOT NULL, "kind" text NOT NULL, "published" boolean NOT NULL);
CREATE TABLE public."StudioEvent" ("visit" text NOT NULL, "event" text NOT NULL, "created" timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,PRIMARY KEY(visit,event), FOREIGN KEY (visit) REFERENCES public."ConversionVisit"(id) ON DELETE CASCADE);
GRANT SELECT, INSERT, UPDATE ON public."StudioLead", public."StudioEdit", public."StudioLink", public."StudioQuote", public."StudioShowcase", public."StudioEvent" TO vock_production_runtime;
GRANT DELETE ON public."StudioLink" TO vock_production_runtime;
CREATE TABLE public."StudioIncident" (
  "hour" timestamp NOT NULL, operation text NOT NULL, code text NOT NULL,
  hits integer NOT NULL DEFAULT 1, "lastSeen" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("hour",operation,code),
  CHECK (hits>0), CHECK (length(operation)<=40), CHECK (length(code)<=24)
);
CREATE INDEX "StudioIncident_lastSeen_idx" ON public."StudioIncident" ("lastSeen");
GRANT SELECT, INSERT, UPDATE, DELETE ON public."StudioIncident" TO vock_production_runtime;
GRANT SELECT ("bookingId", slot) ON public."BookingCapacityGuard" TO vock_production_runtime;
-- The owner-only activity view needs only the audit summary fields (no account secrets or audit mutation).
GRANT SELECT ("actorId", "memberId", event, "createdAt") ON public."AccountAudit" TO vock_production_runtime;
COMMIT;
