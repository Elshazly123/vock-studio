# Portfolio V2 rollout

## Local development and content

This release adds the public portfolio, a portfolio tab in the existing admin, and a homepage showreel selected from published video projects. Owners can manage portfolio content. Other team members need the dedicated portfolio permission. Grant it to trusted editors and use the normal team screen to remove it.

Projects need English and Arabic titles, a unique URL slug, and a category. Client names and localized descriptions and services are optional. Upload a JPEG, PNG, or WebP cover under 650 KiB. The server stores a resized WebP. A cover is required to publish. Publication makes saved edits to a published project visible immediately. Unpublish before editing if you want to stage a private review. Preview links require an authorized admin session. Keep slugs stable after sharing links.

Supported providers include YouTube, Vimeo, and direct HTTPS MP4/WebM on approved hosts. Set `PORTFOLIO_VIDEO_HOSTS` to a comma-separated list of exact hostnames for trusted video storage. Leave it empty to limit playback to YouTube and Vimeo. Use public URLs without query credentials and use media hosts that serve the file directly, without off-host redirects. Enable provider embedding and serve native video with a suitable MIME type and byte-range support. Content owners should provide captions through their video hosting workflow and verify publishing rights. There is no video upload or transcoding service. Video bytes stay on the selected provider.

Fresh local databases can use `npm run db:push` followed by `npm run db:seed`. Four baseline categories are included. No example projects are published by default. For design review, use explicitly labeled local-only fixtures.

## Deploy

1. Back up PostgreSQL and test restoring it in an isolated staging instance. Confirm Phase 1's environment and security requirements.
2. Apply the versioned SQL once to the existing schema, before introducing the new client or running a build that prerenders the sitemap.

   ```bash
   npx prisma db execute --schema prisma/schema.prisma --file prisma/changes/20261128_portfolio.sql
   ```

   This repository uses a versioned standalone SQL change because existing installations have no Prisma migration baseline. Track the successful application in the deployment record. The SQL is transactional. It adds a permission column, three tables, indexes, foreign keys, and four category rows. Existing application data is retained.
3. Run `npm ci` to generate the updated Prisma client, `npm test`, and `npm run build`. Use the matching branch and schema in both build and runtime. Configure approved media hosts where needed. Keep HTTPS and all previous Phase 1 production settings.
4. In staging, verify publishing and unpublishing, private previews, receipt and booking regressions, the homepage reel, localized page metadata, and playback for each configured provider. If using a different public domain, update the canonical domain consistently in the layout, sitemap, robots, and project structured data.

## Roll back

Roll back the application to the verified Phase 1 commit. Leave the additive tables and permission column in PostgreSQL so rollback retains new portfolio work and allows a forward redeploy. Avoid down migrations that drop portfolio data. If retiring the feature permanently, export its records and covers first and review database removal separately.
