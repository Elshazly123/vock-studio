# Phase 1 rollout and credential rotation

## Prepare in staging

1. Back up PostgreSQL and verify you can restore the backup to isolated staging. Use separate staging credentials and independent signing secrets.
2. Configure a new random `SESSION_SECRET` of at least 32 bytes in the production secret manager before approving a release. Share the same configured secret across replicas of that release. Keep `OWNER_PASSWORD` out of steady-state production and manage the owner password through an approved administrative procedure.
3. Verify HTTPS, forwarding headers and same-origin Server Action traffic through the production ingress configuration in staging. Preserve framework origin checks. Configure rate and body limits for authentication, booking, waitlist and upload requests.
4. Exercise authentication, permission changes, receipt review, recovery links, concurrent booking and coupon redemption in staging. Verify mail or messaging operators understand the identity-check procedure for recovery links.
5. Cut over application writers together. A mixed rollout with older booking writers can bypass the new serialization checks. Production smoke checks should use approved synthetic records and must avoid live transfers.

## Database and rollback

No schema migration is required. Existing bookings, prices, counters, customer details, password hashes and proof records remain in PostgreSQL. Booking and coupon writes share a serializable transaction with bounded conflict retries. Coupon redemption uses a conditional database update against the existing uniquely indexed coupon code. The same slot conflict rules apply to customer creation, staff creation, confirmation and receipt submission.

Before a future database-level exclusion constraint, audit legacy overlaps and records with inconsistent durations in a restore. Pending bookings currently expire dynamically. An exclusion constraint needs a separately reviewed reservation lifecycle and migration. Application writers must use the guarded paths in this release.

If rollback is necessary, use a security-reviewed build and keep the newly issued database credentials and signing secret. No database down migration is needed. A rollback to the pre-hardening application restores the old security exposure. In that case restrict public access while restoring a forward fix. Staff may need to sign in again and reissue customer recovery links after a version or secret change.

## Credential rotation plan

The former tracked environment example contained an apparent database credential. Treat it as exposed pending verification by the owner. Also assess where prior seed output went and who could access admin pages that contained password hashes.

1. Identify the affected database role and deployments using it from provider metadata and secret inventory. Review access logs and confirm backups and a recovery contact.
2. Provision a replacement database role with documented minimum privileges. Put the new connection string in the secret manager and verify it through staging or an approved read-only connectivity check. Deploy the reviewed configuration, then revoke the old role or credential and confirm connections using it fail.
3. Rotate the production signing secret at cutover if it was weak, shared, exposed, or its provenance is unclear. This invalidates existing staff sessions and customer cookies and recovery links. Advise staff to sign in again and verify customers before issuing replacement links.
4. If seed logs or password hashes were exposed, reset affected staff passwords using an approved process. Review audit logs, invalidate affected sessions via secret rotation, and review access to logs and artifacts. Removing the old value from the current example does not remove it from Git history. Consider history cleanup separately after revocation.

Recovery links can be reused until their one-hour expiry. Ordinary logout clears the browser cookie. A copied admin cookie remains usable until its signed expiry unless the account is removed, locked, or the signing secret is rotated. Follow provider guidance for audit retention and deploy ingress throttling for production abuse protection.
