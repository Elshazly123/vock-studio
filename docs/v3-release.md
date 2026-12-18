# VOCK v3 release gates
- Keep Preview database isolated. Automated suites execute only on the named preview branch and verify database and runtime role. The fixture transaction rolls back and the separate race cleans its exact fixture IDs.
- Before deploying to Production, create a fresh verified recovery point of the live database; retain the existing backups. Verify counts and media references on a separate recovery branch. A database branch alone is not a backup of external Blob files.
- Review and apply prisma/changes/20261218_production_v3.sql using the production database owner over a verified direct TLS connection. These are additive tables plus narrowly scoped guard read privileges; do not execute staging migrations on production.
- Confirm production deployment readiness (identity, schema, guard, ledger, workflow permissions). Do not use migration on a build. Production promotion requires the owner's approval.
- Smoke test public pages, Arabic/English, admin permissions, then booking and quote paths without creating real payment transactions. Check new bookings and media in place and verify system-health counts. Roll back the application deployment, not the live database, if release fails.
- Schedule current backups, review point-in-time retention and paid old branches, and separately maintain media recovery coverage. Do not delete any backups without owner approval.
