/** @type {import('next').NextConfig} */
const nextConfig={
 images:{minimumCacheTTL:300},
 async headers(){
  const blocked={key:"X-Robots-Tag",value:"noindex, nofollow"};
  const general=[
   {key:"X-Content-Type-Options",value:"nosniff"},
   {key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},
   {key:"X-Frame-Options",value:"SAMEORIGIN"}
  ];
  const privateHeaders=[blocked,{key:"Cache-Control",value:"private, no-store"},{key:"Referrer-Policy",value:"no-referrer"}];
  const privatePaths=["/admin/:path*","/book/:path*","/quote/:path*","/portfolio/upload/:path*"];
  return [
   {source:"/:path*",headers:general},
   ...(process.env.VERCEL_ENV!=="production"||process.env.VOCK_VPS_REHEARSAL==="1"?[{source:"/:path*",headers:[blocked]}]:[]),
   ...privatePaths.map(source=>({source,headers:privateHeaders})),
   {source:"/api/:path*",headers:[blocked]}
  ];
 }
};
module.exports=nextConfig;
