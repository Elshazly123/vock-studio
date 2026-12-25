import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { accountEmailConfig, sendAccountLink } from "../src/lib/account-email";
import { signAccess, verifyAdminAccess } from "../src/lib/auth";
import { backupInput, newAccountToken, newBackupCode, resetTokenInput, secretDigest, revokeAccountSessions } from "../src/lib/account-recovery";

test("admin sessions preserve legacy version zero and authenticate the security version", () => {
  const previous = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = randomBytes(32).toString("hex");
  try {
    assert.deepEqual(verifyAdminAccess(signAccess("admin", "qa-member", 60)), { id: "qa-member", version: 0 });
    const token = signAccess("admin", "qa-member", 60, 5);
    assert.deepEqual(verifyAdminAccess(token), { id: "qa-member", version: 5 });
    assert.equal(verifyAdminAccess(signAccess("admin", "qa-member", -1, 5)), null);
    const [body, sig] = token.split(".");
    const changed = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString()), version: 6 })).toString("base64url");
    assert.equal(verifyAdminAccess(changed + "." + sig), null);
    assert.equal(verifyAdminAccess(signAccess("booking", "qa-member", 60)), null);
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
});

test("recovery tokens and backup codes have separate formats and hash to bounded digests", () => {
  const token = newAccountToken();
  const code = newBackupCode();
  assert(resetTokenInput.safeParse(token).success);
  assert(!resetTokenInput.safeParse(code).success);
  assert.match(backupInput.parse(code.toUpperCase()), /^[a-f0-9]{32}$/);
  assert.match(secretDigest(token), /^[a-f0-9]{64}$/);
  assert.notEqual(newAccountToken(), token);
});

test("Preview email fails closed, and the adapter accepts only its approved test recipient", async () => {
  const recipient = "qa@example.test";
  const env = {
    ACCOUNT_EMAIL_MODE: "test", VERCEL_ENV: "preview", NODE_ENV: "production",
    ACCOUNT_EMAIL_TEST_RECIPIENT: recipient, ACCOUNT_EMAIL_API_KEY: randomBytes(24).toString("hex"),
    ACCOUNT_EMAIL_FROM: "test@example.test", ACCOUNT_RECOVERY_ORIGIN: "https://preview.example.test",
  };
  assert.equal(accountEmailConfig(recipient, { ...env, ACCOUNT_EMAIL_MODE: "live" }), null);
  assert.equal(accountEmailConfig(recipient, { ...env, ACCOUNT_EMAIL_MODE: "off" }), null);
  assert.equal(accountEmailConfig("other@example.test", env), null);
  assert.equal(accountEmailConfig(recipient, { ...env, ACCOUNT_RECOVERY_ORIGIN: "http://preview.example.test" }), null);
  const config = accountEmailConfig(recipient, env);
  assert(config);
  const original = globalThis.fetch;
  const token = newAccountToken();
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(url, "https://api.resend.com/emails");
      const payload = JSON.parse(String(init?.body));
      assert.deepEqual(payload.to, [recipient]);
      assert(payload.text.includes("/admin/reset-password#token=" + token));
      return new Response(null, { status: 200 });
    };
    assert(await sendAccountLink(config, recipient, "reset", token));
  } finally { globalThis.fetch = original; }
});

test("session revocation increments the current account version and audits only successful updates", async()=>{
 const calls:unknown[]=[];
 const fake = {teamMember:{updateMany:async (args:unknown)=>{calls.push(args);return {count:1}}},accountAudit:{create:async (args:unknown)=>{calls.push(args);return {id:"qa-audit"}}}} as unknown as Parameters<typeof revokeAccountSessions>[0];
 assert.equal(await revokeAccountSessions(fake,{id:"qa",sessionVersion:2}),true);
 assert.deepEqual((calls[0] as {data:unknown}).data,{sessionVersion:{increment:1}});
 assert.equal((calls[0] as {where:{sessionVersion:number}}).where.sessionVersion,2);
 assert.equal((calls[1] as {data:{event:string}}).data.event,"session.revoked_all");
 const noMatch={...fake,teamMember:{updateMany:async()=>({count:0})}} as unknown as Parameters<typeof revokeAccountSessions>[0];
 const before=calls.length;
 assert.equal(await revokeAccountSessions(noMatch,{id:"qa",sessionVersion:1}),false);
 assert.equal(calls.length,before);
});
