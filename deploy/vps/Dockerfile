# Rehearsal image, NOT approved for public production.
FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
COPY next.config.js security-headers.cjs postcss.config.js tailwind.config.ts tsconfig.json ./
COPY src ./src
COPY public ./public
COPY tests ./tests
COPY vercel.json ./
COPY .github/workflows/security-release.yml ./.github/workflows/security-release.yml
COPY scripts ./scripts
COPY deploy/vps/preflight.mjs deploy/vps/preflight.test.mjs deploy/vps/verify-db.mjs deploy/vps/check-isolation.mjs deploy/vps/check-isolation.test.mjs deploy/vps/synthetic-owner.mjs deploy/vps/booking-acceptance.mjs ./deploy/vps/
# Build uses a fictitious isolated database URL, never build-time secrets.
ENV NEXT_TELEMETRY_DISABLED=1 VOCK_VPS_REHEARSAL=1 NODE_ENV=production ACCOUNT_EMAIL_MODE=off
RUN npm test && node --test scripts/image-migration.test.mjs scripts/catalog-migration-core.test.mjs deploy/vps/preflight.test.mjs deploy/vps/check-isolation.test.mjs src/lib/local-media.test.mjs
RUN DATABASE_URL=postgresql://vock_rehearsal_runtime:build-only@127.0.0.1:1/vock_vps_rehearsal ./node_modules/.bin/next build
RUN chown -R node:node /app/.next && install -d -m 0700 -o node -g node /var/lib/vock-media
USER node
EXPOSE 3000
CMD ["sh","-c","node deploy/vps/preflight.mjs && node deploy/vps/verify-db.mjs && exec ./node_modules/.bin/next start -H 0.0.0.0 -p 3000"]
