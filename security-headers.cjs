// Shared by Next configuration and regression tests. Keep the enforcement
// baseline small while report-only policies are evaluated on real browsers.
const privateHeaders=[
 {key:"X-Robots-Tag",value:"noindex, nofollow"},
 {key:"Cache-Control",value:"private, no-store"},
 {key:"Referrer-Policy",value:"no-referrer"}
];
const enforcedCsp="base-uri 'self'; object-src 'none'; frame-ancestors 'self'";
const permissionsPolicy="camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), clipboard-write=(self)";
const reportingEnabled=env=>env.VERCEL_ENV==="preview"&&env.VOCK_CSP_REPORTS==="1";
function reportOnlyCsp(env){
 const directives=[
  "default-src 'self'",
  "base-uri 'self'", "object-src 'none'", "frame-ancestors 'self'",
  // Next.js bootstrap and GSAP use inline scripts/styles. A nonce-based
  // enforcement policy needs browser acceptance first, not a forced rollout.
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "connect-src 'self' https://*.public.blob.vercel-storage.com https://*.private.blob.vercel-storage.com https://blob.vercel-storage.com",
  "worker-src 'self' blob:",
  "frame-src 'self' https://www.youtube-nocookie.com https://player.vimeo.com https://www.instagram.com https://maps.google.com https://www.google.com",
  "form-action 'self'"
 ];
 if(reportingEnabled(env))directives.push("report-uri /api/security/csp-report");
 return directives.join("; ");
}
function headerRules(env=process.env){
 const general=[
  {key:"X-Content-Type-Options",value:"nosniff"},
  {key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},
  {key:"X-Frame-Options",value:"SAMEORIGIN"},
  {key:"Permissions-Policy",value:permissionsPolicy},
  {key:"Content-Security-Policy",value:enforcedCsp},
  {key:"Content-Security-Policy-Report-Only",value:reportOnlyCsp(env)}
 ];
 const privatePaths=["/admin/:path*","/book/:path*","/quote/:path*","/hours/:path*","/portfolio/upload/:path*"];
 return [
  {source:"/:path*",headers:general},
  ...(env.VERCEL_ENV!=="production"||env.VOCK_VPS_REHEARSAL==="1"?[{source:"/:path*",headers:[privateHeaders[0]]}]:[]),
  ...privatePaths.map(source=>({source,headers:privateHeaders})),
  {source:"/api/:path*",headers:privateHeaders}
 ];
}
module.exports={headerRules,reportOnlyCsp,reportingEnabled,privateHeaders,enforcedCsp};
