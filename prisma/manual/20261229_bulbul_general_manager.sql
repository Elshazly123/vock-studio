-- Additive migration. Apply only to the explicitly reviewed database/branch.
-- Run as migration role in one transaction. Grant only the three new relations
-- to the deployment's already-existing dedicated runtime role.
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
-- Staging only. For production separately review and grant to vock_production_runtime.
GRANT SELECT,INSERT,UPDATE ON public."BulbulGoal",public."BulbulTask",public."BulbulDaily" TO vock_staging_runtime;
-- Remove inherited default DELETE permission on these new tables only.
REVOKE DELETE,TRUNCATE,REFERENCES,TRIGGER ON public."BulbulGoal",public."BulbulTask",public."BulbulDaily" FROM vock_staging_runtime;
