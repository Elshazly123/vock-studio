-- Additive migration. Apply to verified staging only before preview build.
ALTER TABLE "TeamMember" ADD COLUMN IF NOT EXISTS "canQuotations" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS "Quotation" (
"id" TEXT PRIMARY KEY,"reference" TEXT UNIQUE NOT NULL,"token" TEXT UNIQUE NOT NULL,"template" TEXT NOT NULL,"client" TEXT NOT NULL,"project" TEXT NOT NULL,"lines" JSONB NOT NULL,"terms" TEXT NOT NULL,"subtotal" INTEGER NOT NULL,"discount" INTEGER NOT NULL,"total" INTEGER NOT NULL,"depositPercent" INTEGER NOT NULL,"deposit" INTEGER NOT NULL,"balance" INTEGER NOT NULL,"status" TEXT NOT NULL DEFAULT 'draft',"createdBy" TEXT NOT NULL,"expiresAt" TIMESTAMP(3) NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,"viewedAt" TIMESTAMP(3),"acceptedAt" TIMESTAMP(3));
CREATE INDEX IF NOT EXISTS "Quotation_createdAt_idx" ON "Quotation"("createdAt");
