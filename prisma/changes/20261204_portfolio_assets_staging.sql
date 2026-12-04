BEGIN;
DO $g$ BEGIN IF current_database()<>'vock_staging' OR session_user<>'vock_staging_migrator' OR current_user<>'vock_staging_migrator' THEN RAISE EXCEPTION 'Staging only'; END IF; END $g$;
SET LOCAL lock_timeout='5s';
CREATE TABLE public."PortfolioAsset" (id text PRIMARY KEY,"projectId" text NOT NULL REFERENCES public."PortfolioProject"(id) ON DELETE RESTRICT,pathname text UNIQUE NOT NULL,kind text NOT NULL CHECK(kind IN ('video','image')),mime text NOT NULL CHECK(mime IN ('video/mp4','video/webm','image/jpeg','image/png','image/webp')),"expectedBytes" integer NOT NULL CHECK("expectedBytes">0 AND "expectedBytes"<=104857600),"readyAt" timestamp(3),"deletingAt" timestamp(3),"uploadExpiresAt" timestamp(3) NOT NULL,"createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"createdBy" text NOT NULL);
CREATE INDEX "PortfolioAsset_projectId_createdAt_idx" ON public."PortfolioAsset" ("projectId","createdAt");
REVOKE ALL ON public."PortfolioAsset" FROM PUBLIC,vock_staging_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON public."PortfolioAsset" TO vock_staging_runtime;
COMMIT;
