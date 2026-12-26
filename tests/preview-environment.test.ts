import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { siteOrigin, verifyPreviewEnvironment } from "../src/lib/deployment";

const config = {
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "vock-portfolio-v2",
  STAGING_DATABASE_HOST: "ep-gentle-pond-betbuasj.c-9.us-east-2.aws.neon.tech:5432",
  STAGING_DATABASE_NAME: "vock_staging",
  STAGING_DATABASE_USER: "vock_staging_runtime",
  SESSION_SECRET: randomBytes(32).toString("hex"),
};
const connection = new URL("postgresql://ep-gentle-pond-betbuasj.c-9.us-east-2.aws.neon.tech:5432/vock_staging?sslmode=require&sslaccept=strict");
connection.username = "vock_staging_runtime";
connection.password = randomBytes(18).toString("hex");

test("accepts only the configured Preview identity with strict TLS", () => {
  const env = { ...config, DATABASE_URL: connection.href };
  assert.doesNotThrow(() => verifyPreviewEnvironment(env));
  for (const mismatch of [
    connection.href.replace("ep-gentle-pond-betbuasj.", "other-db."),
    connection.href.replace(":5432/vock_staging", ":5432/other"),
    connection.href.replace("vock_staging_runtime", "other_user"),
    connection.href.replace("sslaccept=strict", "sslaccept=accept_invalid_certs"),
    connection.href + "&sslmode=disable",
    connection.href + "&host=other-db.example.com",
  ]) {
    assert.throws(() => verifyPreviewEnvironment({ ...env, DATABASE_URL: mismatch }), /Preview DATABASE_URL/);
  }
  assert.throws(() => verifyPreviewEnvironment({ ...env, STAGING_DATABASE_HOST: undefined }), /Preview requires/);
  assert.throws(() => verifyPreviewEnvironment({ ...env, SESSION_SECRET: undefined }), /SESSION_SECRET/);
});

test("rejects the staging branch in Production and omits unsafe Preview canonical URLs", () => {
  assert.throws(() => verifyPreviewEnvironment({ ...config, VERCEL_ENV: "production" }), /Preview target/);
  assert.doesNotThrow(() => verifyPreviewEnvironment({ VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "main" }));
  assert.equal(siteOrigin({ VERCEL_ENV: "preview", VERCEL_URL: "vock-stage.vercel.app" }), "https://vock-stage.vercel.app");
  assert.equal(siteOrigin({ VERCEL_ENV: "preview", VERCEL_URL: "not-vercel.example" }), null);
});

test("Preview rejects a self-consistent but unapproved database and any Production-only secret", () => {
  const env = { ...config, DATABASE_URL: connection.href };
  const wrong = new URL(connection); wrong.hostname = "prod.example.invalid";
  assert.throws(() => verifyPreviewEnvironment({...env, STAGING_DATABASE_HOST:wrong.host, DATABASE_URL:wrong.href}), /approved isolated/);
  assert.throws(() => verifyPreviewEnvironment({...env, STAGING_DATABASE_NAME:"neondb", DATABASE_URL:connection.href.replace("/vock_staging", "/neondb")}), /approved isolated/);
  assert.throws(() => verifyPreviewEnvironment({...env, STAGING_DATABASE_USER:"vock_production_runtime", DATABASE_URL:connection.href.replace("vock_staging_runtime", "vock_production_runtime")}), /approved isolated/);
  assert.throws(() => verifyPreviewEnvironment({...env, VOCK_PRODUCTION_DATABASE_URL:"synthetic"}), /Production database secret/);
  const pooled = new URL(connection); pooled.hostname = pooled.hostname.replace(".c-9.", "-pooler.c-9.");
  assert.doesNotThrow(() => verifyPreviewEnvironment({...env, STAGING_DATABASE_HOST:pooled.host, DATABASE_URL:pooled.href}));
});
