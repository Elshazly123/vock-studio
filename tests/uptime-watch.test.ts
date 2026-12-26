import test from "node:test";
import assert from "node:assert/strict";
import {probe,runWatch} from "../scripts/uptime-watch-core.mjs";
test("health monitor requires a healthy small JSON response",async()=>{
 assert.equal((await probe("database-health","https://example.invalid",async()=>Response.json({status:"ok"}))).ok,true);
 assert.equal((await probe("database-health","https://example.invalid",async()=>Response.json({status:"unavailable"},{status:503}))).ok,false);
 assert.equal((await probe("database-health","https://example.invalid",async()=>Response.json({status:"bad",data:"secret"}))).reason,"unavailable");
 assert.equal((await probe("database-health","https://example.invalid",async()=>new Response("x".repeat(257)))).reason,"invalid_health");
});
test("uptime monitor retries only failed probes and never follows redirects",async()=>{
 const calls:Record<string,number>={};
 const results=await runWatch(async (input,opts)=>{
  const url=String(input);assert.equal(opts?.method,"GET");assert.equal(opts?.redirect,"manual");
  calls[url]=(calls[url]??0)+1;
  return url.endsWith("/api/health")&&calls[url]===1?new Response(null,{status:503}):new Response(url.endsWith("/api/health")?'{"status":"ok"}':"homepage");
 },async()=>{});
 assert.deepEqual(Object.values(calls).sort(),[1,2]);
 assert(results.every((v:{ok:boolean})=>v.ok));
});
test("uptime monitor exposes only fixed failure category on transport error",async()=>{
 const result=await probe("homepage","https://example.invalid",async()=>{throw new Error("secret URL token")});
 assert.deepEqual(result,{name:"homepage",ok:false,reason:"connection_or_response"});
});
