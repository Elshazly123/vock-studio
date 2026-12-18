-- Apply in a reviewed migration with the matching runtime role.
BEGIN;
CREATE TABLE public."StudioIncident" (
  "hour" timestamp NOT NULL, operation text NOT NULL, code text NOT NULL,
  hits integer NOT NULL DEFAULT 1, "lastSeen" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("hour",operation,code),
  CHECK (hits>0), CHECK (length(operation)<=40), CHECK (length(code)<=24)
);
CREATE INDEX "StudioIncident_lastSeen_idx" ON public."StudioIncident" ("lastSeen");
GRANT SELECT, INSERT, UPDATE, DELETE ON public."StudioIncident" TO vock_staging_runtime;
COMMIT;
