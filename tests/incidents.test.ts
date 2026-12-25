import test from "node:test";
import assert from "node:assert/strict";
import {safeLabels,incidentHour,explainIncident} from "../src/lib/incident-policy";
test("private payloads never become incident labels",()=>assert.deepEqual(safeLabels("customer@example.com","postgresql://password"),{operation:"server.other",code:"unexpected"}));
test("known error codes retain their safe reason",()=>{assert.equal(safeLabels("booking.payment","P2024").code,"P2024");assert.match(explainIncident("P2024")[0],/اتصالات/)});
test("hour buckets aggregate adjacent errors",()=>assert.equal(incidentHour(new Date("2026-12-18T18:59:59Z")).toISOString(),"2026-12-18T18:00:00.000Z"));

import {incidentDomain,incidentSeverity,providerFailureCode,routeIncident,isExpectedFrameworkResponse,summarizeIncidents} from "../src/lib/incident-policy";
test("new integration failures have bounded safe codes and actionable severity",()=>{
 assert.equal(providerFailureCode(400,190),"provider_auth");
 assert.equal(providerFailureCode(429),"provider_rate");
 assert.equal(providerFailureCode(502),"provider_unavailable");
 assert.equal(providerFailureCode(400,"private provider details"),"provider_rejected");
 assert.equal(incidentSeverity("whatsapp.send","provider_auth"),"critical");
 assert.equal(incidentSeverity("email.send","provider_rate"),"warning");
 assert.equal(incidentDomain("booking.confirm","P1001"),"database");
 assert.equal(incidentDomain("portfolio.upload","storage_config"),"portfolio");
 assert.equal(safeLabels("whatsapp.send","Bearer not-real-secret").code,"unexpected");
});
test("incident summary counts actual occurrences, respects severity and bounds category labels",()=>{
 const r=summarizeIncidents([
  {operation:"whatsapp.send",code:"provider_auth",hits:7},
  {operation:"email.send",code:"provider_rate",hits:4},
  {operation:"private@example.invalid",code:"private error detail",hits:2},
  {operation:"booking.create",code:"P1001",hits:3},
  {operation:"booking.proof",code:"unexpected",hits:-4}
 ]);
 assert.deepEqual({hits:r.hits,critical:r.critical,errors:r.errors,warnings:r.warnings},{hits:16,critical:10,errors:2,warnings:4});
 assert(!JSON.stringify(r).includes("private"));
 assert.deepEqual(r.domains[0],["whatsapp",7]);
});
test("framework redirects and controlled HTTP responses are not incidents",()=>{
 assert(isExpectedFrameworkResponse({digest:"NEXT_REDIRECT;replace;/admin/login;307;"}));
 assert(isExpectedFrameworkResponse({digest:"NEXT_HTTP_ERROR_FALLBACK;404"}));
 assert(!isExpectedFrameworkResponse({digest:"NEXT_HTTP_ERROR_FALLBACK;500"}));
 assert(!isExpectedFrameworkResponse(new Error("secret")));
 assert.equal(routeIncident({routeType:"route",routePath:"/api/whatsapp/webhook"}),"whatsapp.webhook");
 assert.equal(routeIncident({routeType:"render",routePath:"/quote/[token]"}),"server.page");
 assert.equal(routeIncident({routeType:"action",routePath:"/private?token=secret"}),"server.action");
});
test("unknown or inherited label cannot leak arbitrary explanation",()=>{
 assert.deepEqual(explainIncident("__proto__"),explainIncident("unexpected"));
});
