const {headerRules}=require("./security-headers.cjs");
/** @type {import('next').NextConfig} */
const nextConfig={
 images:{minimumCacheTTL:300},
 productionBrowserSourceMaps:false,
 poweredByHeader:false,
 async headers(){return headerRules();}
};
module.exports=nextConfig;
