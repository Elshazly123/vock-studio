# Network and release safety — review before activation

Scope: VOCK only. No production deployment, DNS change, new paid feature, production data test, or WhatsApp activation. Keep existing approved staging changes intact. The Phase 2 branch extends the separate Phase 1 review branch.

## S05 — Firewall rollout

Existing project Firewall is active. Preserve its existing rules and their order. Start new decisions with observation, not enforcement. No Attack Mode; never challenge a signed third-party webhook. Do not enable a paid managed ruleset or rate-limiting usage without owner approval.

Suggested **draft only** free custom rule (not a live configuration):
- Name: VOCK reconnaissance paths — observe
- Match: request path equals one of the conventional unrelated configuration/CMS paths in the accompanying draft.
- Action: Log; no header/body logging; both environments.

Use the project Firewall Rules dashboard to create a draft. Review Changes must contain only the intended rule, not other pending edits. Owner publishes the logging rule, reviews Firewall Traffic over representative traffic (including normal booking, management, media and crawlers), and checks false positives. Then add a Preview-only deny rule while keeping Production in log mode. Verify in authorized Preview using synthetic requests and a normal booking flow. Only after owner approval consider Production enforcement; keep prior firewall version available for rollback. Existing Preview booking protections remain untouched.

Observe method-scoped authentication, booking submissions and conversion endpoints in traffic. If justified, propose generous per-IP rate thresholds (initially 5–10× measured legitimate peaks; count is per region) with exceeded requests in log-only mode. Vercel rate limiting is usage-billed; do not add these rules until owner approves forecast cost. Exclude webhook delivery from interactive challenges; signature checks belong in application code. Never add real customer URLs or secret values to rule descriptions.

## S06 — Browser headers

The baseline enforces only base URI, object and framing restrictions. The broader CSP is report-only; inline bootstrap/style compatibility is intentionally preserved at this stage. A follow-up nonce-based script policy requires actual browser testing rather than silently blocking animation, media, or checkout. HTTPS/HSTS are managed by Vercel; do not replace the platform's existing HSTS header with an unreviewed subdomain-wide setting.

The HTTP response disables unused powerful APIs, permits same-origin clipboard writes, disables public production browser source maps and server framework identification, and makes all management-host responses and wallet/booking/quotation/API pages private and non-cacheable. On an approved authenticated preview only, set VOCK_CSP_REPORTS=1 to collect bounded, sanitized directive-only telemetry. Leave it absent in Production. No URLs, script samples, query strings or raw reports are logged. Review Console warnings and logs; remove the flag after review.

Test desktop/mobile Arabic/English; hero animation; fonts; local and embedded video, Instagram, maps; portfolio upload; copy buttons and receipt flow; login, logout and recovery; wallet and quotation; normal synthetic booking. Verify public pages remain indexable and private/rejected pages have noindex plus no-store. Never test against real customers or real payments.

## S07/S08 — Release gate and operational access

1. Keep Vercel Authentication on Preview; fork deployment approval required, source-map access protected, directory listing disabled. Do not remove staff access or change credentials without owner approval. Review Neon and GitHub access in the control plane, and enable MFA through owner account security when available.
2. GitHub owner: protect main in Settings > Branches or Rulesets. Block force pushes and deletion; require a PR before merging; require the uniquely named security-release-gate check to pass (after its first successful run) and branches to be up to date. Do not set a reviewer rule that locks out the only maintainer; arrange independent review where possible. Verify the rule actually applies, including admin bypass settings. The workflow is read-only, has no production secrets and does not deploy. **A workflow alone does not enforce branch protection.**
3. Preserve the existing staging-only work. Merge changes into the approved staging branch only after reviewing its differences; no force push. Preview must use the isolated database with reviewed identity, no Production secrets, and explicitly safe integration modes.
4. Accept a staged deployment only after CI, build, environment identity, browser and permission tests pass. Check the deployment's exact commit SHA. Save a known-good Production deployment ID and recovery point. Obtain separate owner approval before deploying Production. Keep Git-triggered deployment disabled; release from the reviewed main commit with the approved Production preflight and a manual promotion after validation.
5. Following promotion, check TLS/headers, public health, private route isolation, legitimate booking and webhook behavior and logs. Revert to the known-good application deployment if a release regresses. Do not restore a live database merely to roll back application code. If data has changed, reconcile before recovery.

Evidence of local tests is not proof of successful staging/Production acceptance. Record alerts, false positives and unavailable checks before marking the phase complete.
