# Safe Vercel Preview launch

## Release branch and project selection

The preview release branch is `vock-portfolio-v2`. VOCK has two existing Vercel projects connected to the same Git repository. In Vercel, open **Settings → Git** for each project and confirm the repository, team, Project ID and production branch. Record a non-secret review result for both. Select exactly one as the Preview target. Neither project's Production configuration or domains need changes.

| Project review | Before signing off |
| --- | --- |
| Selected VOCK project | Confirm its Project ID and team. Enable Deployment Protection for Preview, enable system environment variables, and verify the **effective Preview** bindings for the deployment method you will use. |
| Other connected VOCK project | Confirm its Project ID and team. For the manual Preview below, leave it untouched. For a future Git push, obtain confirmation that this project will skip this branch or that its effective Preview configuration is also isolated. Both projects can receive the same push. |

If both projects cannot be inspected, do not push. Do not infer project IDs from public aliases. Do not copy Production values into Preview.

## Create and verify the isolated database

1. Create a **separate database provider project or instance**, independent of both production deployments. Start empty. Use synthetic fixtures and the repository seed. Give the migration operator DDL access and create a dedicated runtime login with only this database and the app table operations it requires. The runtime role must have neither production grants nor membership in a role that can gain them. Use separate storage and messaging test resources if added later.
2. Verify the database resource ID, endpoint, database name, and role directly in the provider console. Compare those identities with the Production database identities of **both** VOCK projects. Compare endpoint identities using provider metadata, since pooled and direct URLs can point to the same database. Record that they differ without recording any credentials.
3. Set sensitive values directly in the selected project's **Preview** scope. Check Preview-specific and branch-specific overrides and integration-injected variables. Remove any production database binding from the effective Preview environment through the project owner before continuing. Verify these settings in both build and runtime.

   | Variable | Scope and value |
   | --- | --- |
   | `DATABASE_URL` | Preview only. Dedicated staging runtime URL. Use PostgreSQL TLS with `sslmode=require&sslaccept=strict`. Follow the provider's URL and certificate instructions. |
   | `STAGING_DATABASE_HOST`, `STAGING_DATABASE_NAME`, `STAGING_DATABASE_USER` | Preview only. Copy independently from the confirmed staging resource. Host includes the port only if it appears in the URL. |
   | `SESSION_SECRET` | Preview only. Generate an independent random value of at least 32 bytes. |
   | `OWNER_PASSWORD` | Temporary staging shell only, for creating an absent seed owner. Keep it out of the deployed app environment. |
   | `PORTFOLIO_VIDEO_HOSTS` | Optional Preview-only list of exact approved staging media hostnames. |
   | `VERCEL_ENV`, `VERCEL_URL`, `VERCEL_GIT_COMMIT_REF` | Vercel system settings. Keep automatic system variables enabled. |

4. Confirm the staging endpoint with a metadata-only connection using the staging login and verified TLS. Check the database and role with `SELECT current_database(), current_user;` and check negotiated TLS with `SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid();`. Confirm in the provider console that this login belongs only to staging. Avoid testing credentials against a Production endpoint. The app guard verifies the configured host, database, role, URL options, and presence of a signing secret before Prisma initializes. It does not prove role grants or distinguish two sets of configuration that both mistakenly point to production. Complete the independent comparison above.

## Prepare staging schema and validate

Use a dedicated secure shell with the verified **staging migration** URL injected as `DATABASE_URL`. Do not put it in a command argument or committed file. Run `npm ci` first. Use one of these paths:

- **Empty staging database** — Run `npm run db:push` and `npm run db:seed`. Supply a staging-only owner password through the shell for the seed. This creates the complete current schema and seeded categories in the empty database. Do not also run the incremental SQL.
- **Existing staging database matching Phase 1** — Take a staging backup, verify the baseline schema, then apply `npx prisma db execute --schema prisma/schema.prisma --file prisma/changes/20261128_portfolio.sql` once. Do not use `db:push --accept-data-loss` or reset. Leave staging data in place.

Before inviting reviewers, label the environment as staging in the site settings and use an approved test WhatsApp destination and a non-payable transfer label such as “STAGING — DO NOT TRANSFER.” The seed can include business-facing contact defaults, so check the homepage and booking confirmation explicitly.

Run `npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code` against the staging URL and require a zero exit status. Use the runtime staging login for subsequent app validation, with the independently recorded identity variables and signing secret present. Confirm `npm test` and `npm run build` pass. Vercel must use `npm run build` so the prebuild identity guard runs.

## Launch the protected Preview

After the isolation checks pass and the owner authorizes launch, prefer a manually targeted CLI **Preview** with the clean verified checkout. This avoids a Git push triggering both projects.

1. Use an authenticated CLI scoped to the verified Vercel team. From the verified checkout, set the selected project's non-secret `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` in the shell. Confirm the CLI's selected project and team against the IDs checked above before deploy. If its effective Preview scope differs from the one reviewed, stop and review that scope.
2. Run `vercel deploy --scope <verified-team-slug>` with the selected IDs set. Do not pass `--prod`, promote, alias a Production domain, or pull Production secrets. Confirm the deployment is a protected Preview in the selected project. Check that the other project has no deployment from this operation.
3. On the protected URL, confirm the Preview badge and indexing controls, then exercise owner login, permissions, publishing, real approved provider playback, Arabic mobile layout, booking, coupons, test receipts, and rollback. Use synthetic QA records and sandbox assets. Make no live payments or external customer contact. Confirm the smoke record appears in the isolated staging database.
4. If using Git instead, push only after the branch behavior of **both** projects is verified. Confirm neither uses this branch as its Production branch. Require isolation of any project that will build it and a verified skip for any project that should not. Keep Preview protection enabled.

## Rollback and credential rotation

Disable or remove the affected Preview or redeploy a verified prior Preview revision. Roll back to Phase 1 when needed, leaving the additive portfolio tables and permission intact. Restore from the staging backup only when required and only to a verified staging resource. No down migration is needed. Leave both Production configurations untouched.

Generate separate staging credentials and a signing secret. For an approved rotation, create the replacement staging login, update the Preview binding and independent role identity, verify the new connection, then revoke the old login. Rotate the signing secret separately to invalidate staging sessions and recovery links. Review the [Phase 1 rotation plan](security-rollout.md) for the historical credential. It requires a separate, authorized production procedure.
