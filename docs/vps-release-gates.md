# Consolidated release gates — no production activation
VOCK branch only; no purchase, DNS edit, Neon SQL, or migration of live data. Keep existing site untouched. USD 25/month all-project ceiling; verify checkout including tax/IPv4/backups and administration.

Prepared:
- Local rehearsal schema: 9-table/90-column legacy baseline, adapted additive DDL, 24 resulting table declarations, original overlap exclusion and ALWAYS trigger, runtime grants, synthetic catalog. One transaction, exact local DB/role and Unix socket guard. Six static checks passed; SQL not executed.
- Local bootstrap generates separate secrets in ignored file, checks Compose config, runs offline suites, builds before initializing only empty DB. Docker not available; script not tested as a whole. Synthetic owner setup still required.
- Catalog uploads store normalized JPEGs using content hash and immutable private volume; public catalog route. Old data URLs and Vercel compatibility preserved, no receipts changed. Files retained on reference removal. Full build/route/UI and actual migration untested.
- Nginx TLS/rate-limit template syntax checked under nginx 1.26.3 using temporary loopback listener and synthetic cert. Not installed. Production origin, actual certificate issuance, redirect/default virtual host, IPv6 and trusted proxy need tests. Proxy caps are not full bot protection; Vercel-specific app IP limits must be adapted.
- Read-only host resource checks. No scheduler or paid monitoring.

Remaining gates:
1. Run local Docker build, bootstrap and readiness; create synthetic owner; test booking, availability, deposits, pricing, coupons, waitlist, recovery, media, mobile/desktop and simultaneous bookings; fix actual failures. No production data.
2. Verify actual live DB identity and quota before any read. Obtain consistent pg_dump and matching media snapshot; restore in isolation and compare data/schema/role/constraint/ledger fingerprints. Never use destructive schema sync.
3. Complete production VPS identity, local storage activation, recovery email, trusted proxy/rate-limit, TLS, backups off-server and restore. Determine cost/retention before automation. 
4. Last operator actions: purchase approved VPS within $25 and grant secure access (no passwords/keys in chat). Test private staging and firewall, HTTPS, health, backups, and recovery. Approve release after real test results.
5. Cutover with write freeze, final reconciliation and rollback preserving new bookings. No domain transfer or cancellation before success. Trust/YUVA migrations remain separate.
No claim of 100% readiness/uptime until actual tests. No background work implied.

Acceptance runner now includes a restricted synthetic owner, read-only DB readiness gate, actual concurrent exclusion-constraint test and adjacent-slot acceptance, cleanup of uniquely named fixtures, and loopback HTTP readiness. DB healthcheck waits for TCP to avoid temporary init server. These scripts are prepared, not executed without Docker/PostgreSQL. Manual browser and recovery tests remain mandatory. Rehearsal script is deliberately one-time on fresh local volumes; do not delete a partially initialized volume to retry without inspecting it.

## Free isolated CI rehearsal
Added a branch-scoped GitHub Actions workflow for this already-public repository, using a standard Ubuntu runner only (free according to GitHub billing docs). No paid larger runner, deployment, external data, artifact uploads, cache storage, production secrets, or public ingress. The workflow checks out the exact public revision without credentials, creates synthetic secrets locally, builds the Docker stack, executes the encryption and booking acceptance tests and checks loopback health. Cleanup removes only the ephemeral runner's synthetic Docker volumes; never execute that cleanup against a real server. CI success does not certify production readiness; actual run status must be verified separately. Public logs must never include secrets or customer data.
