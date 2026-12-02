# Phase 4 account security and staging owner recovery

## Staging migration

1. Verify the independent Neon project `vock-studio-staging` and database `vock_staging`. Back it up or take a staging-only branch snapshot first.
2. In Neon SQL Editor, connect to that database as `vock_staging_migrator`. Check `SELECT current_database(), session_user, current_user;`. Run the complete [additive migration](../prisma/changes/20261202_account_security.sql) in one batch. It requires the existing Phase 2 schema. It adds three member fields, four tables, indexes and foreign keys, and grants the existing runtime login just the new read and write permissions. It does not seed, rename, or drop business records. Existing members start at security version zero and keep their existing passwords and permissions.
3. Regenerate Prisma with `npm ci` for the Phase 4 application. The commit must be made available to a separately authorized manual Vercel **Preview** before using the new recovery route. Keep Git deployments disabled for `vock-portfolio-v2`. Keep the existing runtime database binding and separate staging signing secret. Do not run the initial empty-database or initial-admin scripts again on a populated staging database.
4. To roll back application code, leave the added tables and columns in place. A Phase 2 rollback does not enforce session versions or forced changes, so keep the Preview private or stop it while rolling forward. Avoid restoring old password/session state from backups.

## Initial recovery with Neon SQL Editor

No shell or Codespaces session is needed.

1. Wait until the Phase 4 build is available at the verified, protected staging Preview. Confirm `/admin/reset-password` displays **Reset password**. Ensure you have permission to sign in to Vercel Deployment Protection.
2. Open the verified Neon staging project in a private SQL Editor session. Select `vock_staging` and authenticate as `vock_staging_migrator`. Confirm the database and both role values with the identity query above.
3. Paste and run the whole [owner recovery issuance script](../scripts/staging-init/05-issue-owner-recovery.sql). It requires the existing `admin` owner. Check that the transaction committed and open the result grid for the final `SELECT`. It produces one `one_time_token` and `expires_at`. The token expires after ten minutes. A new issuance invalidates the prior unused operator token. The database stores a SHA-256 digest, and issuance is audited.
4. Privately open the verified Preview URL followed by `/admin/reset-password`, and paste `one_time_token` into **Recovery token**. Set and confirm a unique password from your password manager, then submit. Keep the token out of chat, email, screenshots, and shared SQL Editor results. Clear your clipboard once used. Access to this token lets a person reset the staging owner until it is consumed or expires.
5. Sign in as `admin` with the new password. A successful reset consumes the token, unlocks the account, and invalidates existing owner sessions. In **Account security**, generate and privately save the eight backup codes. Configure and verify a recovery email if approved email delivery is enabled.

## Email configuration

The adapter calls Resend over HTTPS. Enable the Resend sender domain and put the provider credentials in server-only environment settings.

| Variable | Value |
| --- | --- |
| `ACCOUNT_EMAIL_MODE` | `off` by default. Use `test` in Preview only when one approved mailbox is available. `live` is accepted only on Vercel Production. |
| `ACCOUNT_EMAIL_TEST_RECIPIENT` | Exact approved mailbox for `test` mode. The adapter never substitutes a different destination. |
| `ACCOUNT_EMAIL_API_KEY` | Scoped Resend API key entered in the environment secret manager. |
| `ACCOUNT_EMAIL_FROM` | Verified Resend sender address or sender name and address. |
| `ACCOUNT_RECOVERY_ORIGIN` | Exact trusted HTTPS origin for the same environment. Use a protected stable Preview alias for staging. No path or query. |

Keep email mode off until the sender and recipient are approved. In test mode, verification and reset messages go only to the configured recipient. Use the signed-in browser to finish verification. If signed out, sign in and reopen the original verification link. Disable provider click tracking or link wrapping for this sender so recovery URL fragments are delivered intact. Live delivery was not exercised in local QA.

## Operations

- Email reset and verification links expire after 15 minutes. Public recovery requests return the same success message for known, unknown, or unavailable addresses. Request counters are shared through PostgreSQL and scoped to a target, a global ceiling, and the platform-provided client IP on Vercel.
- Password changes and all reset methods increment the account security version. An owner staff reset requires the owner's current password, invalidates outstanding staff backup codes, and generates a temporary password shown once. Deliver it through an approved private channel. Until the staff member chooses a new password, their temporary session can only access the password change screen and is denied application admin permissions.
- Backup codes are shown once and consumed individually. Generating a replacement set invalidates all unused codes. All links and codes are persisted as digests. Tokens for a prior password version do not work.
- The staging migrator can review `AccountAudit` through SQL without fetching recovery credentials. Events include issuance, redemption, verified-email changes, code rotation, staff reset, password change, sign-in, and lockout. No plaintext password, token, email address, or source address is stored in the audit table. Review and purge expired rate-limit buckets and stale token rows under the staging retention policy. Keep audit history according to the team's access and retention controls.

From an isolated, migrated local database, run `npm test` and `ACCOUNT_TEST_LOCAL=1 npm run test:account-db` with a local PostgreSQL URL and a temporary signing secret. The integration suite needs a local role that can clean up its fixtures.
