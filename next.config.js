/** @type {import('next').NextConfig} */
const nextConfig={
 images:{minimumCacheTTL:300},
 async headers(){
  const blocked={key:"X-Robots-Tag",value:"noindex, nofollow"};
  if(process.env.VERCEL_ENV!=="production"||process.env.VOCK_VPS_REHEARSAL==="1")return [{source:"/:path*",headers:[blocked]}];
  return ["/admin/:path*","/book/:path*","/api/:path*","/portfolio/upload/:path*"].map(source=>({source,headers:[blocked]}));
 }
};
module.exports=nextConfig;
