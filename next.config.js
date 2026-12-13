/** @type {import('next').NextConfig} */
const nextConfig = {
  // Public Next/Image catalog assets only. Private portfolio and receipt routes use raw images.
  images: { minimumCacheTTL: 300 },
  ...(process.env.VERCEL_ENV === "preview" || process.env.VOCK_VPS_REHEARSAL === "1"
    ? { async headers() {
        return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
      } }
    : {}),
};
module.exports = nextConfig;
