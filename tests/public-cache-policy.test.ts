import assert from "node:assert/strict";
import { test } from "node:test";
import { canCachePublicPayload, PUBLIC_CACHE_MAX_BYTES, PUBLIC_CACHE_SECONDS, PUBLIC_CONTACT_TAG, PUBLIC_HOME_MEDIA_TAG, PUBLIC_CATALOG_TAG } from "../src/lib/public-cache-policy";
test("public cache is short lived and separates catalog/contact/media", () => {
  assert.equal(PUBLIC_CACHE_SECONDS, 60);
  assert.equal(new Set([PUBLIC_CONTACT_TAG, PUBLIC_HOME_MEDIA_TAG, PUBLIC_CATALOG_TAG]).size, 3);
});
test("small public catalog paths can be cached, inline media cannot", () => {
  assert.equal(canCachePublicPayload([{images:["/images/sets/boho1.jpg"]}]), true);
  assert.equal(canCachePublicPayload({heroImages:["data:image/jpeg;base64,AAAA"]}), false);
  assert.equal(canCachePublicPayload({heroImages:["DATA:IMAGE/PNG;BASE64,AAAA"]}), false);
});
test("oversize or non-serializable public payload is not cached", () => {
  assert.equal(canCachePublicPayload("x".repeat(PUBLIC_CACHE_MAX_BYTES)), false);
  assert.equal(canCachePublicPayload("ع".repeat(PUBLIC_CACHE_MAX_BYTES/2)), false);
  assert.equal(canCachePublicPayload(undefined), false);
});
