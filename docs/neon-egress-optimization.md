# Neon egress reduction — phase 1 (2026-12-08 Cairo)

Scope: development branch only. No Production/Preview deployment, no database connection, no paid upgrade, no data deletion, no new storage. Production identity is not proven. Existing images and receipts remain untouched.

Evidence: Neon control-plane metadata previously showed 5.596637859 GB on the candidate Production branch, versus 47,121 bytes on its release QA branch and 4,212 bytes on its backup branch. These are cumulative transfer counters, not query attribution. Legacy image fields are strings containing JSON arrays of URLs or inline Base64. Their actual current bytes are unknown. Previous optimized booking lists and statistics already use pagination and SQL aggregations.

Phase 1: narrow public contact, payment, and booking set queries; isolate homepage image reads; booking-only admin receives IDs/names/active status rather than images; preserve full settings for authorized settings editor and full photos for authorized sets editor. Request-local memoization only; no cross-request caching of financial settings, availability or authorization. Existing UI fallback and locale behavior preserved in code.

Remaining phases (do not run while quota is unknown/exhausted):
1. Confirm free storage quota, allowed commercial usage, expected transfer and request fees before choosing external object storage; no automatic provision or paid upgrade.
2. Verify live DB identity and take a protected recovery point. On isolated copy only, inventory valid image arrays, preserving order, duplicates, original URL entries and MIME. Count and hash decoded data, reject malformed entries rather than silently dropping them. Use bounded, resumable batches; do not output images or credentials.
3. Upload each inline image to immutable content-addressed keys, independently verify original decoded bytes and SHA-256, MIME, and actual rendering. Record old/new mapping privately; do not replace public links before verification. Never expose payment receipts in a public image store.
4. Preserve original arrays in protected backup; atomically compare-and-swap individual fields only after matching hashes and checking concurrent edits. Abort on mismatch. No destructive schema migration. Restore old values if any page or asset fails.
5. Retest Arabic/English, home hero fallback/order, image editing and gallery, admin permissions, payments, booking availability and concurrency. Compare egress from actual controlled before/after observations before claiming savings.
6. Consider persistent tagged cache for public catalog only after testing update invalidation; no stale prices/booking or authorization. Keep current production and prior deploy until explicit release approval.

Phase 1 regression tests: tests/read-projections.test.ts. Full integration and Vercel build deferred until Neon quota allows safe testing.
