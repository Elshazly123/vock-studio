# Bulbul General Manager — executive core (staging)

## Scope
Existing Bulbul and VOCK AI Manager are retained. The owner-only executive room scans enabled overview modules when opened and every five minutes **while visible**, using existing aggregate readers. This is not an unattended background scheduler; that requires separate reviewed auth, budget and production release. No new provider/model request or subscription, no business mutations, no messages, no changes to prices/hours/deposit policies. Separate owner targets, review records and Cairo-day summaries are the only persistent writes (plus the existing bounded rate limiter). Delegated managers keep the previous read-only scoped reports and never access this core.

## Management cycle
- Fixed owner-configured month/goal keys: confirmed sessions, net recorded cash (not profit), accepted quotations (not payment), overdue editing and overdue follow-up ceilings. No invented targets. Month uses Cairo time; monthly targets deliberately do not roll forward. Missing readings stay unknown. Actual booking/refund and wallet rules reuse the prior reports.
- Each deterministic report rule has one stable task key, no duplicate per scan. Acknowledging never implies resolution or approval to act; a successful source read with no matching rule clears it, and recurrence opens the same task with incremented occurrence count. Severity changes reopen a previously reviewed rule. Unavailable/disabled modules cannot clear it. This tracks rule state, not causality or proof a person fixed it.
- Daily summary has one row per Cairo day/module. Latest priority totals and count of cleared rules; missing day/module is not zero. History UI shows scanned days only. No free text, customer names/numbers, payment identifiers or model prompts are stored.
- Commands are strict, same-origin, bounded, owner-only, and recheck owner/session version plus AI policy in the serializable transaction. Optimistic versions prevent stale review/goal edits. A newer scan beats an older one; disabled modules do not appear in history. No automatic outgoing communication.

## Database and release
Apply the additive reviewed `prisma/manual/20261229_bulbul_general_manager.sql` on the dedicated staging database only; schema matches Prisma models. Grants are constrained to SELECT, INSERT and UPDATE on three new tables for the existing staging runtime. No DROP/DELETE or business-table privilege changes. Production grant/migration and release must be separately reviewed. Do not apply staging script to production. Rollback application by redeploying prior preview; three tables are additive and need not be removed.

## Verification
Pure rules tests plus the disposable Postgres + running Next server role acceptance exercise denied access, strict origin, goal version conflicts, real reconciliation, review, clearance/recurrence, history and scope changes, no PII, and no WhatsApp/model or business writes. No synthetic data on production. Unattended scheduling, staff assignment and approved execution remain follow-up work.
