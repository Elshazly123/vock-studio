# VOCK Studio V2 staging database initialization

This bundle targets the Neon project `vock-studio-staging`, database `vock_staging`. It uses `vock_staging_migrator` to install the schema and `vock_staging_runtime` for the application. The Vercel Preview target is `vock-studio-xqfk` for `vock-portfolio-v2`. The DDL was generated from `prisma/schema.prisma` at commit `fd8faf5` with Prisma 5.22.0, from an empty database. The incremental Phase 2 SQL is for installations that already have the Phase 1 schema and must be skipped here.

## Neon SQL Editor

1. Sign in to Neon and open the **vock-studio-staging** project. Verify its project ID and choose the independent **staging Neon branch** in the editor. The Neon database branch and the Git branch are separate. Select database **vock_staging** and connect as **vock_staging_migrator**. Confirm the database endpoint and role belong to that Neon project. The migrator must be able to create objects in `public` and administer grants on this staging database and its schema.
2. In a new SQL Editor query, run the following read-only identity and emptiness check. Expect `vock_staging`, `vock_staging_migrator` twice, and zero existing relations. An unexpected value is a stop condition.

   ```sql
   SELECT current_database() AS database_name, session_user AS login_role,
          current_user AS effective_role,
          (SELECT count(*) FROM pg_class
            WHERE relnamespace = 'public'::regnamespace
              AND relkind IN ('r', 'p', 'v', 'm', 'S', 'f')) AS public_relations;
   ```

3. Paste and run the **entire** [01-initialize-schema.sql](01-initialize-schema.sql) in one execution. Confirm it completes through `COMMIT`. It creates the 12 Prisma tables, indexes, and foreign keys, and inserts the staging-only settings row in the same transaction. A second execution is rejected. If any error appears, roll back and investigate before continuing. Avoid running selections of the file independently.
4. In the same database and as the same migration login, paste and run [02-seed-catalog.sql](02-seed-catalog.sql). This seeds seven sets, three pricing categories, 14 pricing tiers and four portfolio categories from the repository. It creates no accounts, bookings, coupons, waitlist entries or portfolio projects. Re-running it skips catalog entries that already exist.
5. Confirm `vock_staging_runtime` is a dedicated SQL-created login on this Neon branch. It must have no role memberships, ownership, or privileged role attributes. In particular, avoid a role that inherited `neon_superuser` through project-console creation. Paste and run [03-grant-runtime.sql](03-grant-runtime.sql) as the migration login. It revokes database-level PUBLIC CREATE/TEMP and schema-level PUBLIC CREATE in the dedicated staging database, then grants the runtime only the app's required table operations. If a guard rejects a role or the editor's login differs, stop and have the staging project owner correct the staging permissions. The scripts assume dedicated staging roles and rely on the role checks.
6. Bootstrap the staging owner with the hidden terminal procedure below. Then open a new SQL Editor query authenticated as **vock_staging_runtime**, again confirming the staging branch and `vock_staging`. Paste and run [04-verify-runtime.sql](04-verify-runtime.sql) as a single batch. Its CRUD probe rolls back. Expect the counts from step 4, zero portfolio projects, and `staging_admin_ready = true`. It checks that runtime DDL is denied. `backend_tls` describes the database backend connection and can differ from the user-to-Neon-proxy TLS connection. Verify client TLS independently with the dedicated connection settings.
7. If the Neon SQL Editor cannot open a session authenticated as the required named login, use a direct connection from your trusted computer for that file. Select the role in the connection itself and retain the role guards. With a recent `psql` supporting system trust, the equivalent runtime check is as follows. Use the direct host copied from the verified staging console. `-W` prompts interactively. Use a trusted CA file in place of `sslrootcert=system` if your client requires one.

   ```bash
   read -r -p 'Verified direct Neon staging host: ' staging_host
   psql -X -W -v ON_ERROR_STOP=1 \
     "host=$staging_host dbname=vock_staging user=vock_staging_runtime sslmode=verify-full sslrootcert=system" \
     -f scripts/staging-init/04-verify-runtime.sql
   ```

   For files 01–03, use the same form with `user=vock_staging_migrator`, one file per invocation. If the SQL Editor shows only the final transaction status for file 04, use `psql` to see the verification result row.

## Staging contact and payment settings

The main settings row has an empty WhatsApp recipient, a staging address label, and a transfer label of **STAGING — DO NOT TRANSFER**. The app may still show a generic WhatsApp button with no recipient because the current UI always renders it. The seven seeded sets also use the staging address label. Social links and hero video are unset. The generated DDL retains the Prisma defaults for schema parity, so keep the explicit staging settings row and do not reset it to defaults. Use only an approved test destination if reviewers need to exercise contact. Use synthetic receipt images and no real transfers.

## Secure admin bootstrap

Run this from the verified `vock-portfolio-v2` repository root on a trusted computer, using Bash. Save a unique random staging-only owner password in a password manager. The app expects at least 16 characters and at most 72 UTF-8 bytes. Choose the **direct**, verified Neon migration connection for `vock_staging_migrator`, with `sslmode=require&sslaccept=strict`. The bootstrap accepts only these two URL parameters. If Neon adds a different query parameter, remove it for this command while retaining strict TLS. Keep both passwords and the connection URL out of chat, SQL Editor history, Git, Vercel, shell tracing, and command arguments.

```bash
npm ci
(
  set +x
  set -euo pipefail

  read -r -p 'Verified direct Neon staging host (with port if in the URL): ' staging_host
  read -r -s -p 'Direct staging migration URL: ' staging_url
  printf '\n'
  read -r -s -p 'New staging admin password from your password manager: ' staging_admin
  printf '\n'
  read -r -s -p 'Confirm staging admin password: ' staging_admin_confirm
  printf '\n'
  if [[ "$staging_admin" != "$staging_admin_confirm" ]]; then
    printf '%s\n' 'Passwords differ.' >&2
    exit 1
  fi

  builtin printf '%s\n' "$staging_host" "$staging_url" "$staging_admin" |
    node scripts/staging-init/bootstrap-staging-admin.cjs
)
```

The [bootstrap script](bootstrap-staging-admin.cjs) checks the URL and server identity, hashes the password locally with the app's bcrypt implementation, and sends the hash in a parameterized insert. It prints neither the URL, password, nor hash, and leaves an existing owner unchanged. Use the username `admin` in the protected Preview when it is later launched. No `OWNER_PASSWORD` variable is needed in Vercel.

## Preview handoff

Confirm the existing branch-scoped `DATABASE_URL` uses **vock_staging_runtime**, not the migration login, and has `sslmode=require&sslaccept=strict`. The independently configured `STAGING_DATABASE_HOST` must match the runtime URL's exact host, including an explicit port if present. `STAGING_DATABASE_NAME` must be `vock_staging` and `STAGING_DATABASE_USER` must be `vock_staging_runtime`. Keep the staging signing secret separate from production. The runtime binding may use a Neon pooled endpoint if the corresponding identity and client options match the Preview guard. Compare Neon project IDs and branch/endpoint mapping against both production database bindings before launch. This bundle neither changes Vercel nor launches a deployment.

For an already initialized staging database that needs Phase 4 account recovery, follow the [account security migration and operator recovery guide](../../docs/account-security.md).
