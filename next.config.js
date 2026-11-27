/** @type {import('next').NextConfig} */
const nextConfig = process.env.VERCEL_ENV === "preview"
  ? { async headers() {
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
  } }
  : {};

module.exports = nextConfig;
