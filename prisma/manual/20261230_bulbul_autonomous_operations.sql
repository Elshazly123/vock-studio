-- Additive staging-only migration. Apply as migrator; do not change existing table grants.
CREATE TABLE public."BulbulScheduleControl" (
 "id" text PRIMARY KEY CHECK ("id"='main'),
 "enabled" boolean NOT NULL DEFAULT false,
 "version" integer NOT NULL DEFAULT 0 CHECK ("version">=0),
 "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedBy" text
);
INSERT INTO public."BulbulScheduleControl" ("id") VALUES ('main');
CREATE TABLE public."BulbulScheduleRun" (
 "slot" integer PRIMARY KEY CHECK ("slot">0),
 "startedAt" timestamp(3) NOT NULL,
 "finishedAt" timestamp(3),
 "status" text NOT NULL CHECK ("status" IN ('running','success','partial','failed','skipped')),
 "available" integer NOT NULL DEFAULT 0 CHECK ("available" BETWEEN 0 AND 6),
 "unavailable" integer NOT NULL DEFAULT 0 CHECK ("unavailable" BETWEEN 0 AND 6)
);
CREATE TABLE public."BulbulAssignment" (
 "id" text PRIMARY KEY,
 "taskKey" text NOT NULL,
 "occurrence" integer NOT NULL CHECK ("occurrence">0),
 "module" text NOT NULL CHECK ("module" IN ('bookings','finance','quotations','editing','marketing','health')),
 "assigneeId" text NOT NULL,
 "dueDay" text NOT NULL CHECK ("dueDay" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
 "status" text NOT NULL CHECK ("status" IN ('assigned','in_progress','submitted','completed','cancelled')),
 "createdAt" timestamp(3) NOT NULL,
 "approvedBy" text NOT NULL,
 "updatedAt" timestamp(3) NOT NULL,
 "submittedAt" timestamp(3),
 "decidedAt" timestamp(3),
 "decidedBy" text,
 "version" integer NOT NULL DEFAULT 0 CHECK ("version">=0)
);
CREATE UNIQUE INDEX "BulbulAssignment_taskKey_occurrence_key" ON public."BulbulAssignment" ("taskKey","occurrence");
CREATE INDEX "BulbulAssignment_assigneeId_status_idx" ON public."BulbulAssignment" ("assigneeId","status");
CREATE INDEX "BulbulAssignment_status_createdAt_idx" ON public."BulbulAssignment" ("status","createdAt");
CREATE TABLE public."BulbulAssignmentEvent" (
 "id" text PRIMARY KEY,
 "assignmentId" text NOT NULL,
 "actorId" text NOT NULL,
 "event" text NOT NULL CHECK ("event" IN ('approved_assignment','started','submitted','returned','completed','cancelled')),
 "assigneeId" text NOT NULL,
 "dueDay" text NOT NULL,
 "createdAt" timestamp(3) NOT NULL
);
CREATE INDEX "BulbulAssignmentEvent_assignmentId_createdAt_idx" ON public."BulbulAssignmentEvent" ("assignmentId","createdAt");
GRANT SELECT,UPDATE ON public."BulbulScheduleControl" TO vock_staging_runtime;
GRANT SELECT,INSERT,UPDATE ON public."BulbulScheduleRun",public."BulbulAssignment" TO vock_staging_runtime;
GRANT SELECT,INSERT ON public."BulbulAssignmentEvent" TO vock_staging_runtime;
REVOKE INSERT,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public."BulbulScheduleControl" FROM vock_staging_runtime;
REVOKE DELETE,TRUNCATE,REFERENCES,TRIGGER ON public."BulbulScheduleRun",public."BulbulAssignment" FROM vock_staging_runtime;
REVOKE UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public."BulbulAssignmentEvent" FROM vock_staging_runtime;
