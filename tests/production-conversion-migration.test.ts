import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
const migration=(name:string)=>readFileSync(new URL("../prisma/changes/"+name,import.meta.url),"utf8");
const staging=migration("20261214_conversion_analytics_staging.sql");
const production=migration("20261215_conversion_analytics_production_candidate.sql");
const start='CREATE TABLE public."ConversionVisit"';
const end='GRANT SELECT,INSERT ON public."ConversionBooking" TO ';
const extract=(sql:string,role:string)=>sql.slice(sql.indexOf(start),sql.indexOf(end+role+";")+ (end+role+";").length);
test("production conversion DDL matches tested staging DDL with distinct runtime role",()=>{
 assert.equal(extract(production,"vock_production_runtime"),extract(staging,"vock_staging_runtime").replaceAll("vock_staging_runtime","vock_production_runtime"));
});
test("production conversion migration requires exact owner, branch and intermediate schema",()=>{
 for(const item of ["'neondb'","'neondb_owner'","'br-muddy-scene-ax51a97t'","<>24","<>201","<>26","<>208","BEGIN;","COMMIT;"])assert.ok(production.includes(item));
 assert.doesNotMatch(production,/\b(?:DROP|TRUNCATE\s+TABLE|DELETE\s+FROM|UPDATE\s+public)\b/i);
 assert.ok(production.includes("IS DISTINCT FROM"));
});
