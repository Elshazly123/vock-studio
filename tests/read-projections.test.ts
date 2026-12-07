import assert from "node:assert/strict";
import { test } from "node:test";
import { publicContactSelect, homeMediaSelect, paymentSettingsSelect, bookingSetSelect, bookingAdminSetSelect, bookingSetName } from "../src/lib/read-projections";
test("public layout selects contact fields only", () => assert.deepEqual(Object.keys(publicContactSelect).sort(), ["address","facebookUrl","instagramUrl","tiktokUrl","whatsappNumber"]));
test("homepage media is isolated from other settings", () => assert.deepEqual(Object.keys(homeMediaSelect).sort(), ["heroImages","heroVideoUrl","instagramPosts"]));
test("payment settings exclude image columns", () => assert.deepEqual(Object.keys(paymentSettingsSelect).sort(), ["address","transferNumber"]));
test("booking set lookup excludes images and descriptions", () => assert.deepEqual(Object.keys(bookingSetSelect).sort(), ["id","isActive","name","nameEn"]));
test("booking-only administrator lookup excludes images", () => assert.deepEqual(Object.keys(bookingAdminSetSelect).sort(), ["id","isActive","name"]));
test("localized booking title preserves Arabic and English fallback", () => {
  assert.equal(bookingSetName({name:"سيت", nameEn:"Set"}, "ar"), "سيت");
  assert.equal(bookingSetName({name:"سيت", nameEn:"Set"}, "en"), "Set");
  assert.equal(bookingSetName({name:"سيت", nameEn:""}, "en"), "سيت");
});
