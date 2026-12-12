# VOCK VPS migration — isolated rehearsal, not production approval

Budget ceiling: USD 25/month for all projects. No purchase or paid upgrade authorized at this stage. First migrate VOCK in isolation; Trust/YUVA/other projects remain unchanged. A single VPS is a shared failure domain. Confirm actual provider checkout, IPv4, VAT, backup storage, email and renewal costs; no claim of a hard all-inclusive ceiling until verified.

## What is prepared
- Dockerfile for a Node 22 application image, Compose with PostgreSQL 18 (matching candidate source major), internal runtime network, local-only host port 3080, separate credentials, no published DB port. Database service starts empty; app profile is opt-in. No automatic schema push, seeding, data import or migration. Startup rejects cloud DB URLs, live email, Vercel credentials, wrong DB/user and weak secret; checks Prisma columns, capacity exclusion/ALWAYS trigger, ledger and table ownership using read-only SQL. Preview-only SEO and noindex on rehearsal. Not a production security certification.
- Build uses only fictitious DB URL and may require public npm/font downloads. Runtime network has no external internet, so external links/email/media integrations may not work in rehearsal. Existing Vercel checks remain intact. Production Vercel code/domain unchanged.
- Image tags are not immutable digests yet; pin reviewed patched versions before real deployment. Docker and full PostgreSQL integration are not verified by this commit. A fresh schema must be explicitly prepared from reviewed migrations with synthetic data, or restored from a verified authorized isolated backup after sanitization. Do NOT run staging Neon guards or the old production release SQL as-is on the VPS. No production data is required for initial smoke tests.

## Local rehearsal
On a Docker-capable trusted machine, from repo root:
```sh
cp deploy/vps/.env.vps.example deploy/vps/.env.vps
# Fill each of the three fields independently using openssl rand -hex 32.
chmod 600 deploy/vps/.env.vps
docker compose --env-file deploy/vps/.env.vps -f deploy/vps/compose.yaml config --quiet
docker compose --env-file deploy/vps/.env.vps -f deploy/vps/compose.yaml up -d db
# Restore reviewed synthetic fixture schema into this local DB, adapt least-privilege grants.
# Verify trigger, exclusions, role grants and no overlapping bookings before starting app.
docker compose --env-file deploy/vps/.env.vps -f deploy/vps/compose.yaml --profile app up -d --build app
```
Access via localhost:3080 or SSH tunnel only. Do not publish the rehearsal. Secure cookies may require a local TLS setup for admin tests. No real customer data in this stage. Do not use docker compose down -v (would delete volume).

## Required implementation before any public VPS cutover
1. Build and restore drill on local Docker; use fixture data and compare catalog/booking/admin behavior. Verify full test suite, browser on mobile and desktop, and concurrent conflict protection.
2. Implement separate reviewed production VPS environment identity, live recovery email, reverse proxy headers/rate limit, TLS, non-root operator SSH, firewall, bounded resources, disk alerts. Existing account email and portfolio Blob SDK are Vercel-specific; no bypass of their production gate. Implement/verify local private media upload/read/range streaming with safe path handling and authentication; migrate originals with SHA-256. No DRM claim. Optimize public catalog images and preserve backups.
3. Confirm real production DATABASE_URL identity without disclosing secrets; check quota before any read; take fresh consistent encrypted pg_dump plus media backup, verify with isolated restore and data fingerprints, compare old/new schema and all data; preserve roles/constraints/triggers/ledger invariants. Build a VPS-specific guarded additive migration; no destructive schema sync. Store encrypted backup outside VPS, separate credentials, test restore. Decide recovery point/retention and budget before enabling automation.
4. Size production by measured RAM/CPU/disk and load tests, review current checkout price. Buy only with user's explicit approval for total price. Keep old site online while testing, no DNS change. Set up staging on private endpoint; approve release after checks.
5. At cutover, briefly stop old write paths (not dual-write), final incremental reconciliation, switch DNS only after approval, test HTTPS, booking/recovery/media and monitor. Rollback requires reconciling any new bookings/payments first; do not blindly revert DNS with divergent databases. Keep old deployment/database/backup until verified retention milestone and explicit decommission approval.

## Backup design
Use version-compatible pg_dump custom-format from a verified source; verify pg_restore --list, encrypt with independent recipient key, store off-server, restore on separate isolated DB and compare counts/fingerprints. Never log dump contents, passwords, or backup keys. Provider VM backups alone do not prove database consistency. No backup script scheduled yet; no quota-consuming operations in this preparation.

## Verified offline results — 2026-12-09 Cairo
Node 22.16.0: 11/11 preflight tests passed, zero failures. Exact local Git blob hashes matched the committed preflight implementation and test. Docker build now includes this test suite. This environment does not have Docker, Podman, or PostgreSQL executables, so container build, database restoration, runtime SQL checks, browser smoke tests, and load testing remain unexecuted. Production Vercel deployment was verified READY at unchanged main commit 81dfc18b27679718f860ac79ef7117c25b455ccb after preparation. No SQL, service provisioning, DNS edits or production deployment performed.

## Local private portfolio adapter — rehearsal only
The local storage core was tested under Node 22.16.0: 9/9 passed with temporary synthetic byte files, after correcting a file-stream completion problem. The exact core and test blobs matched Git hashes b675c385f7eb41ec8d0ca9a18b7ed0fac9b11301 and f28259498a6302dd95590df30284914f46c3689d. The adapter is active only with isolated VPS rehearsal flags and without Vercel credentials. Existing Vercel Blob paths are retained. Local media uses a separate private Docker volume, bounded streaming, a 1 GiB free-space check, immutable no-overwrite writes, hashed paths, same-origin authenticated upload and existing published/authorized read policy with single HTTP byte ranges. File header and size checks are not full decode or SHA verification of migration sources. The disk check is not a hard aggregate quota; concurrent uploads, process restarts and filesystem failures still require monitoring, orphan reconciliation and capacity tests. Do not expose rehearsal to the internet. Full Next build, route integration/auth/browser playback, race/expiry, real MP4 decode, and durable volume/restore tests are not run. No existing media has been copied; do not replace or delete old files. Catalog Set/hero image upload and production VPS activation remain separate work. Use private local backups and manifest/hash verification before copying any actual asset.

## Offline encrypted backup bundle — 2026-12-10 Cairo
Prepared deploy/vps/backup_bundle.py and test_backup_bundle.py. Tested locally with Python 3.13.5 and GnuPG 2.4.7, 8/8 tests passed (including strict ResourceWarning run). Exact tested Git blob hashes: 987449165605ae8b96a8cc3965a52517995927cf and ee65cb333912130ddc307ca1798ea7a35787a5d4.
This operator-only rehearsal tool packages a pre-existing, immutable, private snapshot directory containing database.dump (custom-format pg_dump) and media/ (hashed local filenames). It streams the archive into GPG public-key encryption, records each file length and SHA-256 inside the encrypted manifest, never overwrites output, and restores only into a newly created private directory. Limit 2 GiB and 10,000 entries for rehearsal; adjust only after measured production needs. Tests use synthetic PGDMP-prefixed bytes, not a real SQL dump. A PGDMP signature does not prove database restoreability. The tool has no SQL or network actions.
On a trusted offline Linux operator workstation with Python >=3.11 and GPG, verify the recipient fingerprint separately, keep the private decryption key offline with a separately protected recovery copy, and record the encrypted SHA-256 in an independent trusted record (recipient encryption alone does not authenticate who created the archive). Use only trusted directories, freeze writers before staging the database/media snapshot, and never pack a live media volume while writes are possible.
Commands from repo root:
    python -W error::ResourceWarning -m unittest discover -s deploy/vps -p test_backup_bundle.py
    python deploy/vps/backup_bundle.py pack /private/snapshot /private/output/backup.gpg --keyring /private/public-keyring --proof FULL_VERIFIED_RECIPIENT_FINGERPRINT
    python deploy/vps/backup_bundle.py unpack /private/output/backup.gpg /private/new-restore-dir --keyring /private/offline-keyring --proof TRUSTED_ENCRYPTED_SHA256
Production blockers: verify source database identity, obtain consistent real pg_dump and matching media snapshot, validate pg_restore --list and actual isolated restore, test every schema constraint and role and compare data fingerprints, choose offsite retention and measure cost, test full recovery including media, catalog images, and required configuration. No real key, backup upload, scheduler, provider purchase, or production dump was created. Keep existing backups and original data. No production use or deletion authorized.

## VPS security preparation
See [VPS security baseline](vps-security.md). Rehearsal Compose is hardened and a structural isolation gate plus SSH template are added. 20 synthetic policy checks executed in the authoring runtime; real Docker/SQL/SSH/firewall tests remain pending. No server, other project, DNS, live credentials or production deployment changed.

## Consolidated preparation
See [release gates](vps-release-gates.md). Synthetic schema, bootstrap, catalog adapter, nginx template and host checks prepared. No real Docker/SQL/browser test or production activation.
