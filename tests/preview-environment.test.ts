import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { siteOrigin, verifyPreviewEnvironment } from "../src/lib/deployment";

const config = {
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "vock-portfolio-v2",
  STAGING_DATABASE_HOST: "staging-db.example.com:5432",
  STAGING_DATABASE_NAME: "staging",
  STAGING_DATABASE_USER: "vock_preview",
  SESSION_SECRET: randomBytes(32).toString("hex"),
};
const connection = new URL("postgresql://staging-db.example.com:5432/staging?sslmode=require&sslaccept=strict");
connection.username = "vock_preview";
connection.password = randomBytes(18).toString("hex");

test("accepts only the configured Preview identity with strict TLS", () => {
  const env = { ...config, DATABASE_URL: connection.href };
  assert.doesNotThrow(() => verifyPreviewEnvironment(env));
  for (const mismatch of [
    connection.href.replace("staging-db.", "other-db."),
    connection.href.replace(":5432/staging", ":5432/other"),
    connection.href.replace("vock_preview", "other_user"),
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
