import {cspReportsEnabled,parseCspReport} from "@/lib/csp-report";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow"};
// Per-instance logging cap, not a distributed rate limiter. Preview access is
// protected and reports require an explicit flag; Production always returns 404.
let windowStart=0,logged=0;
export async function POST(request:Request){
 if(!cspReportsEnabled())return new Response(null,{status:404,headers});
 const outcome=await parseCspReport(request);
 if(outcome.directive){
  const now=Date.now();
  if(now-windowStart>=60_000){windowStart=now;logged=0;}
  if(logged<20){logged++;console.info(JSON.stringify({event:"csp_report_only",directive:outcome.directive}));}
 }
 return new Response(null,{status:outcome.status,headers});
}
