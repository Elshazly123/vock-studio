import assert from "node:assert/strict";
import {test} from "node:test";
import {siteOrigin,verifyProductionEnvironment} from "../src/lib/deployment";

const host="production-db.example.com";
const origin="https://vockstudio.com";
const env={
 VERCEL_ENV:"production",VERCEL_GIT_COMMIT_REF:"main",
 PRODUCTION_DATABASE_BRANCH_ID:"br-example-live",PRODUCTION_DATABASE_HOST:host,PRODUCTION_DATABASE_NAME:"neondb",PRODUCTION_DATABASE_USER:"vock_production_runtime",
 DATABASE_URL:"postgresql://neondb_owner:example-password@"+host+"/neondb?sslmode=require&sslaccept=strict",
 VOCK_PRODUCTION_DATABASE_URL:"postgresql://vock_production_runtime:example-password@"+host+"/neondb?sslmode=require&sslaccept=strict",
 SESSION_SECRET:"a".repeat(64),ACCOUNT_EMAIL_MODE:"live",ACCOUNT_RECOVERY_ORIGIN:origin,
 ACCOUNT_EMAIL_FROM:"VOCK <account@example.com>",ACCOUNT_EMAIL_API_KEY:"example",VOCK_PORTFOLIO_STORE_ID:"store_example_production"
};
test("official domain only applies to Production, Preview remains isolated",()=>{
 assert.equal(siteOrigin(env),origin);
 assert.equal(siteOrigin({VERCEL_ENV:"preview",VERCEL_URL:"preview-vock.vercel.app"}),"https://preview-vock.vercel.app");
 assert.doesNotThrow(()=>verifyProductionEnvironment({VERCEL_ENV:"preview"}));
 assert.doesNotThrow(()=>verifyProductionEnvironment(env));
});
test("production rejects unsafe branch, DB identity, TLS, email and storage settings",()=>{
 for(const invalid of [
  {VERCEL_GIT_COMMIT_REF:"vock-portfolio-v2"},
  {PRODUCTION_DATABASE_NAME:undefined},
  {PRODUCTION_DATABASE_BRANCH_ID:undefined},
  {PRODUCTION_DATABASE_BRANCH_ID:"br-winter-boat-axjsgwru"},
  {PRODUCTION_DATABASE_NAME:"vock_staging"},
  {PRODUCTION_DATABASE_NAME:"vock_recovery"},
  {PRODUCTION_DATABASE_USER:"neondb_owner"},
  {PRODUCTION_DATABASE_HOST:"ep-gentle-pond-betbuasj.c-9.us-east-2.aws.neon.tech"},
  {VOCK_PRODUCTION_DATABASE_URL:env.VOCK_PRODUCTION_DATABASE_URL.replace(host,"different.example.com")},
  {VOCK_PRODUCTION_DATABASE_URL:env.VOCK_PRODUCTION_DATABASE_URL.replace("sslaccept=strict","sslaccept=accept_invalid_certs")},
  {VOCK_PRODUCTION_DATABASE_URL:env.VOCK_PRODUCTION_DATABASE_URL+"&sslmode=disable"},
  {VOCK_PRODUCTION_DATABASE_URL:undefined},
  {VOCK_PRODUCTION_DATABASE_URL:env.DATABASE_URL},
  {SESSION_SECRET:"too-short"},
  {ACCOUNT_RECOVERY_ORIGIN:"https://example.com"},
  {ACCOUNT_EMAIL_MODE:"test"},
  {VOCK_PORTFOLIO_STORE_ID:"store_KjiI4asl4cCsKN3P"},
  {BLOB_STORE_ID:"another-store"}
 ])assert.throws(()=>verifyProductionEnvironment({...env,...invalid}));
});
