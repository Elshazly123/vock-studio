-- Additive, preview-only. Historical paid totals and balances are unchanged.
BEGIN;
ALTER TABLE public."Quotation" ADD COLUMN "walletServiceKey" text, ADD COLUMN "walletHours" integer, ADD COLUMN "walletValidityDays" integer;
ALTER TABLE public."Quotation" ADD CONSTRAINT "Quotation_wallet_terms_check" CHECK (("walletServiceKey" IS NULL AND "walletHours" IS NULL AND "walletValidityDays" IS NULL) OR ("walletServiceKey" IS NOT NULL AND "walletServiceKey" IN ('reels','podcast') AND "walletHours" IS NOT NULL AND "walletHours" BETWEEN 21 AND 1000 AND "walletValidityDays" IS NOT NULL AND "walletValidityDays" BETWEEN 1 AND 3650));
ALTER TABLE public."HoursWalletInfo" ADD COLUMN "quoteId" text UNIQUE REFERENCES public."Quotation"(id) ON DELETE RESTRICT, ADD COLUMN state text NOT NULL DEFAULT 'active' CHECK(state IN ('active','frozen','closed')), ADD COLUMN "frozenAt" timestamp(3);
CREATE TABLE public."WalletPayment" (id text PRIMARY KEY, "walletId" text NOT NULL REFERENCES public."HoursWallet"(id) ON DELETE RESTRICT, kind text NOT NULL CHECK(kind IN ('payment','refund')), "amountCents" integer NOT NULL CHECK("amountCents">0), method text NOT NULL CHECK(method IN ('cash','instapay','bank_transfer','card','wallet','other','legacy')), reference text NOT NULL DEFAULT '', "actorId" text NOT NULL, reason text NOT NULL DEFAULT '', "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "WalletPayment_walletId_createdAt_idx" ON public."WalletPayment" ("walletId","createdAt");
CREATE INDEX "WalletPayment_createdAt_idx" ON public."WalletPayment" ("createdAt");
CREATE UNIQUE INDEX "WalletPayment_one_initial_sale" ON public."WalletPayment" ("walletId") WHERE kind='payment';
CREATE TABLE public."WalletEvent" (id text PRIMARY KEY, "walletId" text NOT NULL REFERENCES public."HoursWallet"(id) ON DELETE RESTRICT, event text NOT NULL, "actorId" text NOT NULL, details jsonb NOT NULL, "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "WalletEvent_walletId_createdAt_idx" ON public."WalletEvent" ("walletId","createdAt");
INSERT INTO public."HoursWalletInfo" ("walletId",label,version,"updatedAt") SELECT id,"totalHours"::text || ' ساعة',0,CURRENT_TIMESTAMP FROM public."HoursWallet" w WHERE NOT EXISTS (SELECT 1 FROM public."HoursWalletInfo" i WHERE i."walletId"=w.id);
INSERT INTO public."WalletPayment" (id,"walletId",kind,"amountCents",method,"actorId",reason,"createdAt") SELECT 'legacy-'||id,id,'payment',round("paidAmount"::numeric*100)::int,'legacy',"createdBy",'Historical paid package', "createdAt" FROM public."HoursWallet";
GRANT SELECT, INSERT ON public."WalletPayment",public."WalletEvent" TO vock_staging_runtime;
COMMIT;
