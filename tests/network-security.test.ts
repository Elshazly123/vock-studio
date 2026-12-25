import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {NextRequest} from "next/server";
import {middleware} from "../src/middleware";
import {isPrivateAdminPath} from "../src/lib/admin-host";
import {cspReportsEnabled,parseCspReport,sanitizeCspDirective,CSP_REPORT_LIMIT_BYTES} from "../src/lib/csp-report";

const {headerRules,reportOnlyCsp,reportingEnabled}=createRequire(import.meta.url)("../security-headers.cjs") as {
 headerRules:(env:Record<string,string|undefined>)=>{source:string;headers:{key:string;value:string}[]}[];
 reportOnlyCsp:(env:Record<string,string|undefined>)=>string;
 reportingEnabled:(env:Record<string,string|undefined>)=>boolean;
};
function ruleHeaders(env:Record<string,string>,source:string){
 return Object.fromEntries(headerRules(env).filter(x=>x.source===source).flatMap(x=>x.headers.map(h=>[h.key,h.value])));
}
test("minimal enforced CSP and report-only policy preserve expected embedded providers and upload flow",()=>{
 const h=ruleHeaders({VERCEL_ENV:"production"},"/:path*");
 assert.match(h["Content-Security-Policy"],/object-src 'none'/);
 assert.match(h["Content-Security-Policy"],/frame-ancestors 'self'/);
 assert.doesNotMatch(h["Content-Security-Policy"],/script-src/);
 for(const value of ["www.youtube-nocookie.com","player.vimeo.com","www.instagram.com","maps.google.com","*.private.blob.vercel-storage.com"])assert(h["Content-Security-Policy-Report-Only"].includes(value));
 assert.match(h["Permissions-Policy"],/camera=\(\)/);
 assert.match(h["Permissions-Policy"],/clipboard-write=\(self\)/);
 assert.doesNotMatch(h["Content-Security-Policy-Report-Only"],/unsafe-eval|report-uri/);
 assert(!("X-Robots-Tag" in h));
});
test("private management, booking, quote, wallet, upload and API responses have no-store and noindex",()=>{
 for(const source of ["/admin/:path*","/book/:path*","/quote/:path*","/hours/:path*","/portfolio/upload/:path*","/api/:path*"]){
  const h=ruleHeaders({VERCEL_ENV:"production"},source);
  assert.equal(h["Cache-Control"],"private, no-store");
  assert.equal(h["X-Robots-Tag"],"noindex, nofollow");
  assert.equal(h["Referrer-Policy"],"no-referrer");
 }
 assert.equal(ruleHeaders({VERCEL_ENV:"preview"},"/:path*")["X-Robots-Tag"],"noindex, nofollow");
});
test("encoded, alternate separator and nested path spellings stay protected",()=>{
 for(const path of ["/%2561dmin/login","//admin/login","/portfolio%2Fupload/x","/portfolio%5Cupload/x","/x/../admin","/ADMIN","/%zz"]){
  assert(isPrivateAdminPath(path),path);
 }
 for(const path of ["/administer","/portfolio","/portfolio/media/x","/book/activity","/pricing"]){
  assert(!isPrivateAdminPath(path),path);
 }
});
test("production public host rejects private routes, management responses and redirects are private",()=>{
 const previous=process.env.VERCEL_ENV;
 process.env.VERCEL_ENV="production";
 try{
  for(const path of ["/admin","/%61dmin/login","/admin/bookings/export","/portfolio/upload/x"]){
   const r=middleware(new NextRequest("https://vockstudio.com"+path,{headers:{host:"vockstudio.com","x-forwarded-host":"manage.vockstudio.com"}}));
   assert.equal(r.status,404);
   assert.equal(r.headers.get("cache-control"),"private, no-store");
  }
  for(const path of ["/","/admin/login","/pricing","/robots.txt"]){
   const r=middleware(new NextRequest("https://manage.vockstudio.com"+path,{headers:{host:"manage.vockstudio.com"}}));
   assert.equal(r.headers.get("cache-control"),"private, no-store");
   assert.equal(r.headers.get("x-robots-tag"),"noindex, nofollow");
  }
  const publicPage=middleware(new NextRequest("https://vockstudio.com/pricing",{headers:{host:"vockstudio.com"}}));
  assert.equal(publicPage.headers.get("x-robots-tag"),null);
 }finally{if(previous===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=previous;}
});
test("CSP report collection is explicitly enabled only in Preview, never Production",()=>{
 for(const env of [{VERCEL_ENV:"production",VOCK_CSP_REPORTS:"1"},{VERCEL_ENV:"preview"},{VERCEL_ENV:"preview",VOCK_CSP_REPORTS:"0"},{VERCEL_ENV:"preview",VOCK_CSP_REPORTS:"1"}]){
  const flag=cspReportsEnabled(env);
  assert.equal(flag,reportingEnabled(env));
  assert.equal(reportOnlyCsp(env).includes("report-uri /api/security/csp-report"),flag);
 }
 assert.equal(cspReportsEnabled({VERCEL_ENV:"production",VOCK_CSP_REPORTS:"1"}),false);
});
test("CSP telemetry returns only an enumerated directive, discarding URLs, samples and tokens",async()=>{
 const report={"csp-report":{"effective-directive":"script-src-elem","document-uri":"https://example.test/private?token=synthetic","script-sample":"synthetic secret","blocked-uri":"https://example.test/private"}};
 assert.equal(sanitizeCspDirective(report),"script-src-elem");
 const req=new Request("https://example.test/api/security/csp-report",{method:"POST",headers:{"content-type":"application/csp-report","sec-fetch-site":"same-origin"},body:JSON.stringify(report)});
 assert.deepEqual(await parseCspReport(req),{status:204,directive:"script-src-elem"});
 assert.equal(sanitizeCspDirective({"csp-report":{"effective-directive":"invalid synthetic text"}}),null);
});
test("telemetry rejects wrong media types, cross-site, malformed and oversized streams",async()=>{
 const req=(body:string,headers:Record<string,string>={})=>new Request("https://example.test/api/security/csp-report",{method:"POST",headers:{"content-type":"application/csp-report",...headers},body});
 assert.equal((await parseCspReport(req("{}",{"content-type":"text/plain"}))).status,415);
 assert.equal((await parseCspReport(req("{}",{"sec-fetch-site":"cross-site"}))).status,403);
 assert.equal((await parseCspReport(req("{"))).status,400);
 assert.equal((await parseCspReport(req("x".repeat(CSP_REPORT_LIMIT_BYTES+1)))).status,413);
 assert.equal((await parseCspReport(req("{}",{"content-length":"999999"}))).status,413);
});
test("release gate cannot auto-deploy or access Production credentials",()=>{
 const workflow=readFileSync(new URL("../.github/workflows/security-release.yml",import.meta.url),"utf8");
 const vc=JSON.parse(readFileSync(new URL("../vercel.json",import.meta.url),"utf8"));
 assert.equal(vc.git.deploymentEnabled,false);
 assert.match(workflow,/contents: read/);
 assert.match(workflow,/persist-credentials: false/);
 assert.match(workflow,/npm audit .*--audit-level=high/);
 assert.match(workflow,/npm run build/);
 assert.doesNotMatch(workflow,/pull_request_target|\$\{\{\s*secrets\.|vercel (deploy|promote)|prisma db push/);
});
