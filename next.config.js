/** @type {import('next').NextConfig} */
const nextConfig = (process.env.VERCEL_ENV === "preview" || process.env.VOCK_VPS_REHEARSAL === "1")
  ? { async headers() {
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
  } }
  : {};

module.exports = nextConfig;
