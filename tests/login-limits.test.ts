import assert from "node:assert/strict";
import { test } from "node:test";
import { admitLogin, trustedLoginNetwork, LOGIN_REQUEST_LIMITS } from "../src/lib/login-limits";

test("untrusted and malformed forwarding headers are ignored", () => {
  assert.equal(trustedLoginNetwork("192.0.2.1", false), null);
  assert.equal(trustedLoginNetwork("192.0.2.1, 198.51.100.5", true), null);
  assert.equal(trustedLoginNetwork("not-an-ip", true), null);
  assert.equal(trustedLoginNetwork(" 192.0.2.1 ", true), "192.0.2.1");
  assert.equal(trustedLoginNetwork("2001:db8::1", true), "2001:db8::1");
});

test("gates expensive password verification with independent network, target and global budgets", async () => {
  const calls: [string,string,number][] = [];
  const take = async (scope:string,key:string,max:number) => {calls.push([scope,key,max]);return true;};
  assert.equal(await admitLogin(" Staff ", "192.0.2.1", take), true);
  assert.deepEqual(calls, [
    ["login:network","192.0.2.1",LOGIN_REQUEST_LIMITS.network],
    ["login:target","staff",LOGIN_REQUEST_LIMITS.target],
    ["login:global","all",LOGIN_REQUEST_LIMITS.global],
  ]);
  for (const rejected of ["login:network","login:target","login:global"]) {
    assert.equal(await admitLogin("Staff","192.0.2.1", async scope => scope !== rejected), false);
  }
  assert.equal(await admitLogin("Staff",null,async scope=>scope!=="login:global"),false);
  await assert.rejects(admitLogin("Staff",null,async()=>{throw Error("rate store unavailable");}));
});
