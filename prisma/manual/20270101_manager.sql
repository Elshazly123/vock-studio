BEGIN;
CREATE TABLE public."AiControl" (
id TEXT PRIMARY KEY CHECK (id='main'), "managerEnabled" BOOLEAN NOT NULL DEFAULT TRUE, "customerEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
"managerTopics" TEXT[] NOT NULL CHECK ("managerTopics" <@ ARRAY['overview','bookings','finance','quotations','editing','marketing','health']::text[] AND cardinality("managerTopics")<=7),
"customerTopics" TEXT[] NOT NULL CHECK ("customerTopics" <@ ARRAY['catalog','podcast','reels','location','photography','editing','booking','contact','policy']::text[] AND cardinality("customerTopics")<=9),
"modelMonthlyLimit" INTEGER NOT NULL DEFAULT 0 CHECK ("modelMonthlyLimit" BETWEEN 0 AND 300),
version INTEGER NOT NULL DEFAULT 0 CHECK(version>=0), "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedBy" TEXT);
INSERT INTO public."AiControl"(id,"managerTopics","customerTopics") VALUES ('main',ARRAY['overview','bookings','finance','quotations','editing','marketing','health'],ARRAY['catalog','podcast','reels','location','photography','editing','booking','contact','policy']);
CREATE TABLE public."AiUsageHour" (
hour TIMESTAMP(3) NOT NULL, audience TEXT NOT NULL CHECK (audience IN ('owner','customer')), topic TEXT NOT NULL CHECK(topic IN ('overview','bookings','finance','quotations','editing','marketing','health','catalog','podcast','reels','location','photography','booking','contact','policy')),
outcome TEXT NOT NULL CHECK(outcome IN ('local','ai','unavailable','disabled','model_reserved') OR outcome ~ '^quality_[a-z_]{1,40}, hits INTEGER NOT NULL DEFAULT 1 CHECK(hits>0),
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





CREATE TABLE public."BulbulGoal" (
 "period" text NOT NULL CHECK ("period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 "key" text NOT NULL CHECK ("key" IN ('monthly_sessions','monthly_cash','accepted_quotes','overdue_edits','overdue_followups')),
 "target" integer NOT NULL CHECK ("target" BETWEEN 0 AND 100000000),
 "version" integer NOT NULL DEFAULT 0 CHECK ("version">=0),
 "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedBy" text NOT NULL,
 PRIMARY KEY ("period","key")
);
CREATE TABLE public."BulbulTask" (
 "key" text PRIMARY KEY,
 "module" text NOT NULL CHECK ("module" IN ('bookings','finance','quotations','editing','marketing','health')),
 "severity" text NOT NULL CHECK ("severity" IN ('urgent','today','watch')),
 "status" text NOT NULL DEFAULT 'open' CHECK ("status" IN ('open','reviewed','cleared')),
 "occurrences" integer NOT NULL DEFAULT 1 CHECK ("occurrences">0),
 "firstSeen" timestamp(3) NOT NULL,
 "lastSeen" timestamp(3) NOT NULL,
 "lastChecked" timestamp(3) NOT NULL,
 "reviewedAt" timestamp(3),
 "reviewedBy" text,
 "clearedAt" timestamp(3),
 "version" integer NOT NULL DEFAULT 0 CHECK ("version">=0)
);
CREATE INDEX "BulbulTask_module_status_idx" ON public."BulbulTask" ("module","status");
CREATE TABLE public."BulbulDaily" (
 "day" text NOT NULL CHECK ("day" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
 "module" text NOT NULL CHECK ("module" IN ('bookings','finance','quotations','editing','marketing','health')),
 "checkedAt" timestamp(3) NOT NULL,
 "urgent" integer NOT NULL CHECK ("urgent">=0),
 "today" integer NOT NULL CHECK ("today">=0),
 "watch" integer NOT NULL CHECK ("watch">=0),
 "cleared" integer NOT NULL CHECK ("cleared">=0),
 PRIMARY KEY ("day","module")
);

GRANT SELECT,INSERT,UPDATE ON public."BulbulGoal",public."BulbulTask",public."BulbulDaily" TO vock_production_runtime;

REVOKE DELETE,TRUNCATE,REFERENCES,TRIGGER ON public."BulbulGoal",public."BulbulTask",public."BulbulDaily" FROM vock_production_runtime;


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
GRANT SELECT,UPDATE ON public."BulbulScheduleControl" TO vock_production_runtime;
GRANT SELECT,INSERT,UPDATE ON public."BulbulScheduleRun",public."BulbulAssignment" TO vock_production_runtime;
GRANT SELECT,INSERT ON public."BulbulAssignmentEvent" TO vock_production_runtime;
REVOKE INSERT,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public."BulbulScheduleControl" FROM vock_production_runtime;
REVOKE DELETE,TRUNCATE,REFERENCES,TRIGGER ON public."BulbulScheduleRun",public."BulbulAssignment" FROM vock_production_runtime;
REVOKE UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public."BulbulAssignmentEvent" FROM vock_production_runtime;
), hits INTEGER NOT NULL DEFAULT 1 CHECK(hits>0),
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





CREATE TABLE public."BulbulGoal" (
 "period" text NOT NULL CHECK ("period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 "key" text NOT NULL CHECK ("key" IN ('monthly_sessions','monthly_cash','accepted_quotes','overdue_edits','overdue_followups')),
 "target" integer NOT NULL CHECK ("target" BETWEEN 0 AND 100000000),
 "version" integer NOT NULL DEFAULT 0 CHECK ("version">=0),
 "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedBy" text NOT NULL,
 PRIMARY KEY ("period","key")
);
CREATE TABLE public."BulbulTask" (
 "key" text PRIMARY KEY,
 "module" text NOT NULL CHECK ("module" IN ('bookings','finance','quotations','editing','marketing','health')),
 "severity" text NOT NULL CHECK ("severity" IN ('urgent','today','watch')),
 "status" text NOT NULL DEFAULT 'open' CHECK ("status" IN ('open','reviewed','cleared')),
 "occurrences" integer NOT NULL DEFAULT 1 CHECK ("occurrences">0),
 "firstSeen" timestamp(3) NOT NULL,
 "lastSeen" timestamp(3) NOT NULL,
 "lastChecked" timestamp(3) NOT NULL,
 "reviewedAt" timestamp(3),
 "reviewedBy" text,
 "clearedAt" timestamp(3),
 "version" integer NOT NULL DEFAULT 0 CHECK ("version">=0)
);
CREATE INDEX "BulbulTask_module_status_idx" ON public."BulbulTask" ("module","status");
CREATE TABLE public."BulbulDaily" (
 "day" text NOT NULL CHECK ("day" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
 "module" text NOT NULL CHECK ("module" IN ('bookings','finance','quotations','editing','marketing','health')),
 "checkedAt" timestamp(3) NOT NULL,
 "urgent" integer NOT NULL CHECK ("urgent">=0),
 "today" integer NOT NULL CHECK ("today">=0),
 "watch" integer NOT NULL CHECK ("watch">=0),
 "cleared" integer NOT NULL CHECK ("cleared">=0),
 PRIMARY KEY ("day","module")
);

GRANT SELECT,INSERT,UPDATE ON public."BulbulGoal",public."BulbulTask",public."BulbulDaily" TO vock_production_runtime;

REVOKE DELETE,TRUNCATE,REFERENCES,TRIGGER ON public."BulbulGoal",public."BulbulTask",public."BulbulDaily" FROM vock_production_runtime;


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
GRANT SELECT,UPDATE ON public."BulbulScheduleControl" TO vock_production_runtime;
GRANT SELECT,INSERT,UPDATE ON public."BulbulScheduleRun",public."BulbulAssignment" TO vock_production_runtime;
GRANT SELECT,INSERT ON public."BulbulAssignmentEvent" TO vock_production_runtime;
REVOKE INSERT,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public."BulbulScheduleControl" FROM vock_production_runtime;
REVOKE DELETE,TRUNCATE,REFERENCES,TRIGGER ON public."BulbulScheduleRun",public."BulbulAssignment" FROM vock_production_runtime;
REVOKE UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public."BulbulAssignmentEvent" FROM vock_production_runtime;
COMMIT;
