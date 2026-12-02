-- VOCK Studio V2 Phase 4. Apply once to the existing Phase 2 staging schema.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
SET LOCAL search_path = public, pg_catalog;

DO $guard$
BEGIN
  IF current_database() <> 'vock_staging' OR session_user <> 'vock_staging_migrator'
     OR current_user <> 'vock_staging_migrator' THEN
    RAISE EXCEPTION 'Connect to the verified staging project as vock_staging_migrator in vock_staging.';
  END IF;
  IF to_regclass('public."TeamMember"') IS NULL OR to_regclass('public."PortfolioProject"') IS NULL THEN
    RAISE EXCEPTION 'Phase 2 staging schema is required.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vock_staging_runtime' AND rolcanlogin) THEN
    RAISE EXCEPTION 'The staging application runtime login must already exist.';
  END IF;
END
$guard$;

-- AlterTable
ALTER TABLE "TeamMember" ADD COLUMN     "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "recoveryEmail" TEXT,
ADD COLUMN     "sessionVersion" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "AccountToken" (
    "id" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "email" TEXT,
    "memberId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountBackupCode" (
    "id" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountBackupCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountRateLimit" (
    "id" TEXT NOT NULL,
    "hits" INTEGER NOT NULL DEFAULT 1,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountRateLimit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountAudit" (
    "id" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "actorId" TEXT,
    "memberId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AccountToken_digest_key" ON "AccountToken"("digest");

-- CreateIndex
CREATE INDEX "AccountToken_memberId_purpose_idx" ON "AccountToken"("memberId", "purpose");

-- CreateIndex
CREATE INDEX "AccountToken_expiresAt_idx" ON "AccountToken"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "AccountBackupCode_digest_key" ON "AccountBackupCode"("digest");

-- CreateIndex
CREATE INDEX "AccountBackupCode_memberId_idx" ON "AccountBackupCode"("memberId");

-- CreateIndex
CREATE INDEX "AccountRateLimit_expiresAt_idx" ON "AccountRateLimit"("expiresAt");

-- CreateIndex
CREATE INDEX "AccountAudit_createdAt_idx" ON "AccountAudit"("createdAt");

-- CreateIndex
CREATE INDEX "AccountAudit_memberId_createdAt_idx" ON "AccountAudit"("memberId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TeamMember_recoveryEmail_key" ON "TeamMember"("recoveryEmail");

-- AddForeignKey
ALTER TABLE "AccountToken" ADD CONSTRAINT "AccountToken_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "TeamMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountBackupCode" ADD CONSTRAINT "AccountBackupCode_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "TeamMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;


REVOKE ALL ON TABLE "AccountToken", "AccountBackupCode", "AccountRateLimit", "AccountAudit"
  FROM PUBLIC, vock_staging_runtime;
GRANT SELECT, INSERT, UPDATE ON TABLE "AccountToken", "AccountBackupCode", "AccountRateLimit"
  TO vock_staging_runtime;
GRANT INSERT ON TABLE "AccountAudit" TO vock_staging_runtime;
GRANT SELECT ("id") ON TABLE "AccountAudit" TO vock_staging_runtime;

COMMIT;
