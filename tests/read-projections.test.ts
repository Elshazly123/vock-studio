import assert from "node:assert/strict";
import { test } from "node:test";
import { publicContactSelect, homeMediaSelect, paymentSettingsSelect, bookingSetSelect, bookingAdminSetSelect, bookingSetName, bookingTransitionSelect, bookingReplaySelect, adminSettingsSelect } from "../src/lib/read-projections";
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

test("booking confirmation and replay never select receipt bytes", () => {
  assert.equal("paymentProofUrl" in bookingTransitionSelect, false);
  assert.equal("paymentProofUrl" in bookingReplaySelect, false);
  assert.deepEqual(Object.keys(bookingTransitionSelect).sort(), ["id","status","date","startTime","setId","tierHours","createdAt","couponCode","price","discountAmount"].sort());
  assert.deepEqual(Object.keys(bookingReplaySelect).sort(), [...Object.keys(bookingTransitionSelect),"categoryId","customerName","customerPhone","customerEmail","notes","depositAmount","cancellationHours"].sort());
});
test("admin settings select includes exactly the editable settings", () => {
  assert.deepEqual(Object.keys(adminSettingsSelect).sort(), ["address","facebookUrl","heroImages","heroVideoUrl","instagramPosts","instagramUrl","tiktokUrl","transferNumber","whatsappNumber"].sort());
});
