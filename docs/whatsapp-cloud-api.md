# WhatsApp Cloud API – VOCK, gated release

Preview defaults to OFF. Existing WhatsApp links remain unchanged. Do not unregister the existing mobile Business number or migrate it before confirming official coexistence eligibility and reviewing history/number preservation with the owner. No new subscription or customer send is authorized by this release.

1. Create/configure a Meta business app and WhatsApp test number. In the Vercel dashboard set sensitive variables on **Preview only**: WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_WABA_ID, WHATSAPP_APP_SECRET, WHATSAPP_VERIFY_TOKEN (random >=24 chars), WHATSAPP_GRAPH_VERSION (current supported version), WHATSAPP_UTILITY_RATE_MICROS (verified Egyptian utility per-message rate in millionths of USD, at least 3600), WHATSAPP_TEST_RECIPIENT (owner-approved Egyptian mobile). Then WHATSAPP_SEND_MODE=test. Only owner can send hello_world to the allowed destination; no client data leaves preview. Test with the Meta test number, not existing production number.
2. Confirm Coexistence with Meta or an approved provider that supports it, no migration without explicit owner agreement. Use Meta-approved utility templates, language ar, only BODY and exact texts defined in src/lib/whatsapp-policy.ts. Supply realistic sample values on template submission. Template rejection or reclassification blocks sending. No marketing or bulk messaging. Establish and record actual customer opt-in before sending.
3. Apply prisma/whatsapp-v1.sql to the verified staging database and grant SELECT, INSERT, UPDATE on both new tables to vock_staging_runtime. Apply to production separately, after backup verification and preview approval; grant only SELECT, INSERT, UPDATE to vock_production_runtime. No destructive migrations.
4. Configure production only after test and approval. WHATSAPP_COEXISTENCE_VERIFIED=yes only after confirming the current number is safely linked; WHATSAPP_SEND_MODE=live only after signoff. Webhook URL https://vockstudio.com/api/whatsapp/webhook, verify token and subscription messages, HMAC required. For receive-only setup, keep WHATSAPP_SEND_MODE=off and WHATSAPP_CONFIRMATIONS_AUTO=no. With verified production coexistence and valid webhook credentials, set WHATSAPP_WEBHOOK_ENABLED=yes to permit only inbound signed events and the challenge. This does not enable outbound sends or require a paid utility-rate configuration. Disable the explicit webhook flag to stop receive-only ingestion. Subscribe to messages only; no history sync. Stage Vercel protection must remain enabled; verify production webhook with controlled test and no client sends. 
5. $2/month estimate is reserved transactionally, Cairo month, all attempts counted, no automatic resend. Verify current applicable Meta rate before enabling and periodically thereafter; stop when rate/eligibility changes. This is an app-local ceiling, not an account-wide Meta invoice guarantee. Keep other paid traffic disabled if strict budget. No charge incurred merely by this code.
6. Reconcile Meta invoice and actual delivery statuses, check opt-outs, verify controls and masked history. To stop immediately redeploy with WHATSAPP_SEND_MODE=off, and revoke provider credentials if needed. Never share secrets in chat or commits. 

## Confirmation-only automation
Activate WHATSAPP_CONFIRMATIONS_AUTO=yes only together with approved production live mode. Only new confirmed transitions (including manual and paid-hours bookings) may auto-send; no backfill, reminder, cancellation, edit, quote, or other automatic traffic. Customer consent is optional and stored for that booking. The new v2 template vock_booking_invoice_ar_v2 shows date, service, location, duration, total, deposit required, net recorded paid, and actual remaining, not an assertion of payment. Use exact Arabic BODY from policy. Existing payment records are not changed. Before publishing run whatsapp-v1.sql (if not already run) and whatsapp-confirmation-v2.sql and grant only runtime access to WA tables. The confirmation dispatch is isolated from booking commit and failure never reverses a confirmed booking. No background retries or marketing.
Catalog delete is a safe logical archive: active=false + archivedAt; lists omit archived rows, sold package and booking snapshots remain intact. Fixed packages can be configured again as a new offering. Draft quotations are cancelled and archived, never physically deleted. No new DELETE grants.

## One-time production invoice probe
Keep WHATSAPP_CONFIRMATIONS_AUTO=no and WHATSAPP_WEBHOOK_ENABLED=yes. Set WHATSAPP_PRODUCTION_TEST_RECIPIENT to the owner-approved Egyptian mobile number (Production Secret, never in source), WHATSAPP_UTILITY_RATE_MICROS to a verified conservative reservation rate of at least 4000 (500 attempts max at 4000), and WHATSAPP_SEND_MODE=production_test. This mode allows only the owner to send one synthetic approved invoice with zero amounts and clear test labels, through the real number, template verification, normal budget ledger, and status webhook. It creates no booking, payment or customer data. The attempt is globally deduplicated, including rejected or ambiguous results; do not retry automatically or create additional attempts without review. After verification turn off production_test or obtain explicit approval before switching to live. Remove the production test recipient when no longer needed.

### Owner-reviewed permission rejection
Only after reviewing a definite provider code 10 rejection and correcting access, set WHATSAPP_PRODUCTION_TEST_PERMISSION_RETRY=yes in Production. This permits one additional manually initiated owner probe of the identical approved recipient and template; the original rejected ledger record is never removed. The retry has a single distinct reservation key. No retry after accepted, failed delivery, unknown, any different error or recipient, or a previous retry. Numeric provider subcodes for production probes are visible alongside the base code; no raw error response or token is stored. Disable this flag after the retry.

### Delivery diagnostics
For signed, correctly scoped status callbacks with a matching message and recipient, store only the first valid numeric delivery error code (and optional numeric subcode) in the existing ledger errorCode field. Never store or log raw provider details, recipient payloads, or chat contents. A repeated authenticated failure can fill a previously missing code; a delivered/read status cannot regress and clears stale error codes. Historic failed rows with no received/stored code stay explicitly unavailable unless Meta sends another matching callback. This change does not unlock another send, enable automation, or alter the budget.

### Owner-approved delivery diagnostic (single use)
Only after the owner expressly approves one final diagnostic, configure Production WHATSAPP_PRODUCTION_TEST_DIAGNOSTIC_RETRY=yes and WHATSAPP_PRODUCTION_TEST_PERMISSION_RETRY=no; retain production_test mode and automatic=no. The existing original attempt must be the exact definite code 10 rejection without a provider ID, and the permission retry must have an accepted provider ID, the same recipient and template, definite failed status, and no stored code. Reserve one distinct global diagnostic key inside the serializable, budgeted transaction. Any third reservation, even rejected/unknown/failed, blocks all further diagnostic sends. No send runs on deploy. No retry if the prior attempt is delivered, pending, or has an error code. Disable the flag after review and keep automatic off until successful delivery and owner approval.


## Manager v3 — release with sending OFF
Apply `prisma/changes/20261228_whatsapp_manager_v3.sql` as a reviewed additive migration on an isolated test branch first. On each environment, grant SELECT, INSERT, UPDATE on the two new tables only to its dedicated runtime role; explicitly remove its inherited default DELETE, TRUNCATE, REFERENCES, TRIGGER grants on these two new tables. Verify owner and runtime are separate, confirm the singleton is paused, and keep production sending OFF, automation=no, diagnostic retries=no, webhook=yes. Do not reset or push the schema. Do not backfill historical consent to a phone number.

Consent is optional, exact normalized phone-bound, and attested by customer or authorized employee; changing the number invalidates the old consent. Existing invoice template/body is unchanged. When explicitly activated later, a confirmed transition writes its one queue job within the booking transaction; after-commit processing reserves the budget and deduplication key before any provider POST. Active leases, any existing ledger attempt, stale data, opt-out, missing consent, paused control and revoked staff permissions block unsafe sends. After an ambiguous result, there is no automatic retry. Owner-only review permits at most one budgeted retry after a definite transient failure (130429/131016), five-minute cooldown, within 24 hours. A separate owner action can recover a fresh pre-reservation job with no ledger. Jobs expire after 24 hours; no old booking backfill. The queue endpoint is dormant unless the owner separately approves a schedule and configures WHATSAPP_QUEUE_WORKER_ENABLED=yes and a strong CRON_SECRET; after-commit processing and owner recovery work without a subscription or cron. An already-reserved request may complete during pause. The hard $2 app-local estimated monthly ceiling includes all attempts, not actual Meta billing. Staff manual permission is off by default, direct quotations remain blocked until a verified recipient is stored. No changes to mobile WhatsApp history or Meta settings.


## Manager V4 — operations and pre-activation checks

No production activation, database migration, pricing change, new automatic message type,
or increase to the existing USD 2/month estimated reservation cap is required by this change.

- Owner-only offline simulation uses fictional inputs; it does not call Meta, create a job,
  reserve estimated cost, or contact a recipient. Its outcome describes policy checks, not
  a real delivery test.
- Owner-only on-demand Meta read-only probe checks the exact Arabic utility templates
  (name, approval, category, language and body). No phone numbers, credentials, raw provider
  text, or template payloads are returned. Preview cannot perform the actual provider probe.
  Missing/unapproved optional manual templates do not imply the confirmation template failed.
  The local webhook configuration status is not a proof of webhook delivery.
- Stale processing jobs can be reconciled by the owner. Any ledger reservation is treated
  conservatively. A fresh unreserved stale job is moved to review (not queued); an expired
  one is skipped. Compare-and-set protects against an active worker. This operation does
  not dispatch or reserve a message. The existing separately gated, owner-reviewed retry
  flow remains unchanged.
- Booking management shows queue creation, ledger creation and current recorded results
  with their original timestamps, not invented intermediate states. Staff see only their
  own ledger and queue details; owner can see all. Older intermediate delivery statuses
  cannot be reconstructed from the existing snapshot schema.
- The ledger supports month/type/status/booking/last-four search and pages of 50 rows.
  The owner-only CSV contains aggregate estimated reserved costs by month, kind and status,
  including tests; it contains no customer details and is not a Meta invoice.
- Failed signed status callbacks also add sanitized incidents to the existing monitoring
  system. No new outbound notification channel is enabled.

Before merging: run full CI type check/tests/build with unrelated dummy DB credentials,
review the preview and verify the owner/staff permission boundaries. Only the owner may
approve production deployment or activation; leave customer automation paused.
