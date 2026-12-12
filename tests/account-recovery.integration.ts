import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, test } from "node:test";
import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/auth";
import { newAccountToken, newBackupCode, redeemAccountReset, redeemBackupCode, secretDigest, takeRecoveryLimit } from "../src/lib/account-recovery";

const url = new URL(process.env.DATABASE_URL ?? "");
assert(["127.0.0.1", "localhost"].includes(url.hostname) && process.env.ACCOUNT_TEST_LOCAL === "1",
  "This integration test requires an explicitly enabled local PostgreSQL database.");
const fixture = "qa-account-" + randomBytes(8).toString("hex");
let hashed: string;

before(async () => {
  hashed = await hashPassword(newAccountToken());
  await prisma.teamMember.create({ data: { id: fixture, username: fixture, name: "Local QA only", passwordHash: hashed } });
});
after(async () => {
  await prisma.accountAudit.deleteMany({ where: { memberId: fixture } });
  await prisma.teamMember.deleteMany({ where: { id: fixture } });
  await prisma.$disconnect();
});

async function seedToken(expiresAt: Date, purpose = "reset", version = 0) {
  const token = newAccountToken();
  await prisma.accountToken.create({ data: { memberId: fixture, purpose, version, expiresAt, digest: secretDigest(token) } });
  return token;
}

test("expired, unknown, malformed, unrelated-purpose and non-owner operator tokens are rejected", async () => {
  for (const token of [
    "invalid", newAccountToken(), await seedToken(new Date(0)),
    await seedToken(new Date(Date.now() + 60_000), "verify_email"),
    await seedToken(new Date(Date.now() + 60_000), "operator_reset"),
  ]) assert.equal(await redeemAccountReset(token, hashed), false);
});

test("simultaneous redemption by the same token has one winner and revokes stale versions", async () => {
  const now = Date.now();
  const token = await seedToken(new Date(now + 60_000));
  const other = await seedToken(new Date(now + 60_000));
  const outcomes = await Promise.all([redeemAccountReset(token, hashed), redeemAccountReset(token, hashed)]);
  assert.deepEqual(outcomes.sort(), [false, true]);
  assert.equal(await redeemAccountReset(token, hashed), false);
  assert.equal(await redeemAccountReset(other, hashed), false);
  const member = await prisma.teamMember.findUniqueOrThrow({ where: { id: fixture }, select: { sessionVersion: true } });
  assert.equal(member.sessionVersion, 1);
});

test("backup codes are bound to the account and are consumed once", async () => {
  const code = newBackupCode();
  await prisma.accountBackupCode.create({ data: { memberId: fixture, digest: secretDigest(code.replace(/-/g, "")) } });
  assert.equal(await redeemBackupCode("other", code, hashed), false);
  const outcomes = await Promise.all([redeemBackupCode(fixture, code, hashed), redeemBackupCode(fixture, code, hashed)]);
  assert.deepEqual(outcomes.sort(), [false, true]);
  assert.equal(await redeemBackupCode(fixture, code, hashed), false);
});

test("distributed rate limits enforce the cap under concurrent requests", async () => {
  const outcomes = await Promise.all(Array.from({ length: 8 }, () => takeRecoveryLimit("qa-rate", fixture, 3)));
  assert.equal(outcomes.filter(Boolean).length, 3);
});
