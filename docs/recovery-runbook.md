# VOCK staging recovery runbook

Verified 2026-12-04 UTC. No production database or existing staging branch was changed.

## Resources
- Source: Neon project `icy-wave-13323410`, branch `br-super-snow-beoo3eg7`, database `vock_staging`.
- Recovery: Neon project `calm-leaf-18775786`, branch `br-steep-fire-bea6gw8f`, database `vock_recovery`.
- Initial logical archive: `recovery_archive.snapshots` ID `staging-20261204-initial`, with payloads in `recovery_archive.table_data`.
- Verified physical snapshot: `snap-blue-frost-bexvmz89`.
- Restore drill branch: `br-soft-pond-bejcfjkc`. Never make this branch the default or attach it to the application without a separately reviewed release.

The Free plan has finite project, branch, storage, compute and point-in-time restore limits. Do not upgrade plans, delete old branches or snapshots, or create resources beyond the free allowance to perform backups. Keep the two recovery compute endpoints suspended when unused. Confirm plan and capacity before subsequent backups.

## Verified evidence
The original capture used a repeatable-read, read-only source transaction. It included 24 public tables, 194 rows, 58 constraints, 62 total indexes, one function and one always-enabled user trigger. All 24 table content fingerprints and counts matched both the logical restore and the independent snapshot restore. Row checks used a deterministic, ordered MD5 content fingerprint for accidental corruption detection, not encryption or adversarial integrity.

## Repeatable logical archive
1. Confirm the exact source and destination identities. Read the source only; never write, migrate or delete source data.
2. Capture table and column definitions (types, defaults, nullability), constraints, independent index DDL, function definitions, trigger definitions and enabled mode, ownership/grants metadata, comments and every public table's JSONB row payload in one repeatable-read read-only transaction (UTC timezone, public/pg_catalog search path).
3. The initial source had only ordinary permanent public tables, no custom scalar types, sequences, identity/generated columns, views, partitioning, custom collations, RLS or large objects. If new features or extensions appear, extend and test the archive/restore process before declaring a complete backup. Never silently omit them.
4. Per table use count(*) and md5(coalesce(string_agg(md5(to_jsonb(t)::text),'' ORDER BY md5(to_jsonb(t)::text)),'')); serialize payload as JSON text to avoid loss of numeric precision. Validate every returned payload and reject truncation. Never log rows, credentials or other private contents.
5. Compare schema metadata and fingerprints with the last verified archive. If unchanged, skip the duplicate.
6. Append a unique timestamped header to recovery_archive.snapshots and one row per table to recovery_archive.table_data in a single target transaction. Verify count and digest of each stored array against the capture before commit. Do not overwrite or delete existing archives. Monitor project storage and available compute; stop and alert before exhausting the free allowance.
7. An archived copy is not a live replica. The public schema and existing snapshot preserve the initial verified restore; newer archive IDs represent newer points in time.

## Restore safely
- Never restore over staging or production. Create an isolated empty test database or restore branch within verified free limits.
- Restore only a selected complete archive: create tables, populate JSONB row arrays with jsonb_populate_recordset, recreate functions, primary/unique/check/exclusion constraints, independent indexes, foreign keys and triggers (including original enable mode), then check all row counts and fingerprints.
- The archive records ACL and owner metadata but deliberately does not reproduce source privileges or global role passwords on the isolated recovery project. Review and restore required least-privilege grants and secret configuration separately before any app cutover.
- The physical snapshot was restored with finalize=false. No active branch was replaced.
- Database archives include file references and in-database content, not the bytes of externally hosted video or Vercel Blob objects. External media and deployment environment secrets need separate protected backups. No customer rows or secrets belong in GitHub.
- The six-hour native recovery window remains unchanged. Periodic archives reduce the risk of losing older states; they cannot guarantee zero data loss between backup times.
