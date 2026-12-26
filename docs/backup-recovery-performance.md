# Database recovery and performance operations

- Keep automatic snapshots on a daily schedule with at least seven days of retention. Verify the newest successful snapshot, not just the schedule, before each release.
- Before a high-risk release create a fresh snapshot. Rehearse recovery into an isolated temporary branch; never replace or reset the production branch for a drill.
- Compare aggregate counts and deterministic fingerprints of ordered rows; compare table columns, constraints, indexes and triggers, and validate runtime role privileges. Record only counts and match results, never customer data, passwords, raw URLs or fingerprints in public CI logs.
- Expire the isolated recovery branch after validation. Keep backup retention and branch cleanup distinct; never delete an unknown branch or snapshot.
- A database snapshot does not back up private Blob assets. Maintain an independently secured encrypted media backup and rehearse restore before relying on it; do not commit actual backup files to Git.
- Use bounded staging-only load and UI tests, not bursts against production. Check public homepage, booking and health endpoints at low frequency; monitor connection pool timeouts, 5xx, and response time. Keep current database credentials, isolation and pricing intact until tested changes are approved.
- Public legacy homepage images may now use a versioned JPEG/PNG/WebP URL; original database bytes remain intact. Unpublished/private portfolio covers and payment images remain uncached.
- If a release regresses, roll back the app deployment first. Database restore or swap is a separate owner-approved operation and may lose changes since the snapshot.
