-- Additive preview rehearsal only; production must be reviewed and migrated separately.
BEGIN;
CREATE TABLE public."InternalHoursOffer" (
 id text PRIMARY KEY, name text NOT NULL, hours integer NOT NULL CHECK(hours BETWEEN 1 AND 1000),
 price double precision NOT NULL CHECK(price>0 AND price<=1000000), active boolean NOT NULL DEFAULT true,
 "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" timestamp NOT NULL
);
CREATE TABLE public."HoursWalletInfo" (
 "walletId" text PRIMARY KEY REFERENCES public."HoursWallet"(id) ON DELETE RESTRICT,
 label text NOT NULL, "renewedFromId" text, "codeHash" text UNIQUE,
 version integer NOT NULL DEFAULT 0 CHECK(version>=0), "updatedAt" timestamp NOT NULL
);
GRANT SELECT,INSERT,UPDATE ON public."InternalHoursOffer",public."HoursWalletInfo" TO vock_staging_runtime;
REVOKE DELETE ON public."InternalHoursOffer",public."HoursWalletInfo" FROM vock_staging_runtime;
GRANT SELECT ("actorId","memberId",event,"createdAt") ON public."AccountAudit" TO vock_staging_runtime;
COMMIT;
