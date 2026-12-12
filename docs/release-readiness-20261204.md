# VOCK release gate — 2026-12-04
Staging branch: vock-portfolio-v2. Do not promote a Preview; it uses the independent staging database and TEST ONLY transfer number.
## Before production
- Choose the canonical production project/domain (two VOCK projects exist). Obtain explicit approval for that target. Keep the other project's routing intact.
- Inventory production schema, existing bookings, conflicts, pricing, coupons, accounts and settings without extracting PII/secrets. Confirm actual prices and bank transfer destination in the dashboard.
- Create a verified production Neon backup; prepare environment-specific SQL from prisma/changes in dependency order; review existing constraints and overlap before applying. The staging SQL intentionally refuses production. Never use db push/reset or copy staging data/accounts into production.
- Set independent production credentials, verified recovery sender/domain, signing secret, and correct canonical site origin. Ensure retired Preview hosts cannot access staging; do not weaken protection.
- Verify latest Preview READY and integration/unit results. Run real browser acceptance: mobile/desktop, permission-denied routes, owner recovery/backup codes, cash records, reschedule/cancel, portfolio upload and publish/unpublish. Portfolio needs real approved media, not QA fixtures.
- Reconcile real received payments manually; a deposit requirement, receipt image, or booking status is not proof of cash collected. Confirmed cash duration changes use current tier and retain the existing discount amount capped at the new tier. Original deposit requirement is retained; recorded refunds only after external payment.
- Stage a production-target build without assigning public domains; verify schema compatibility, health, account recovery, booking and payment. Promote that tested production deployment only after the release gate passes.
- Rollback: restore previous deployment if application fails, preserve new financial and booking records; don't rewind a live database unless explicit recovery decision with reconciliation of writes after backup.
- Monitor runtime errors, capacity conflicts, database use and real booking conversion; existing hourly monitoring is staging only.
