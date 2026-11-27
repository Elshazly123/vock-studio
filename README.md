# VOCK Studio

منصة حجز سيتات التصوير في مدينة نصر. الموقع بيدعم العربي والإنجليزي، حجز باقات البودكاست والريلز، دفع الديبوزيت بتحويل يدوي، ولوحة إدارة للحجوزات والأسعار والفريق.

The app uses Next.js 15 App Router, React, TypeScript, Prisma and PostgreSQL. Customers submit image proof of a manual transfer. Staff review the proof and confirm the booking in the dashboard. The app does not initiate or verify a live bank transfer.

## Local development

Use Node.js 24 LTS and an isolated PostgreSQL database. Configure `DATABASE_URL` with the local database URL. Generate `SESSION_SECRET` with `openssl rand -hex 32` and store it in the ignored `.env` file or the environment's private secret store. Set a unique `OWNER_PASSWORD` of at least 16 characters and at most 72 UTF-8 bytes for first-time local seeding. Copy only the placeholders in `.env.example` and fill them locally.

```bash
npm ci
npm run db:push
npm run db:seed
npm run dev
```

Run the schema and seed commands only against disposable local or staging data. The seed updates catalog fixtures. It creates the `admin` account if missing and leaves an existing owner's password and permissions in place. In Codex Cloud, use the existing checkout and the private environment file installed alongside the isolated database, then start the database before Next.js.

Use `npm test` for the repeatable security unit checks, `npm audit` for the dependency advisory scan, and `npm run build` followed by `npm start` for production-mode local validation. Prisma installation needs `binaries.prisma.sh`; builds using Google fonts need `fonts.googleapis.com` and `fonts.gstatic.com`.

## Bookings and admin access

A booking gets a signed browser cookie after creation. For a different browser or a booking made before this release, staff with booking access can copy a recovery link from the booking row after verifying the customer's identity. The link expires after one hour. Treat it as confidential and send it through the verified contact channel.

Customers upload JPEG, PNG or WebP. The browser converts the selected image for preview. The server checks the submitted format, bounds the decoded input to 512 KiB and four million pixels, then re-encodes it to JPEG. Receipts are served through an authenticated admin route. Legacy raster data URLs can still be reviewed if they pass validation. Arrange secure resubmission for any legacy proof that cannot be rendered.

Admin requests use signed expiring cookies and retrieve current permissions server-side. Account lockout is per username. Configure ingress rate limiting for authentication and public booking, waitlist and upload traffic. Use HTTPS for production cookies.

See the [Phase 1 rollout and credential rotation notes](docs/security-rollout.md).

## Portfolio

See the [Portfolio V2 guide](docs/portfolio-rollout.md) for publishing, approved media sources, the additive schema change, deployment, and rollback.

For an isolated staging release, follow the [Vercel Preview launch guide](docs/vercel-preview.md).
