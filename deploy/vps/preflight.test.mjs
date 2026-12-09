import assert from "node:assert/strict";
import {test} from "node:test";
import {validateRehearsal} from "./preflight.mjs";
const env={VOCK_VPS_REHEARSAL:"1",NODE_ENV:"production",ACCOUNT_EMAIL_MODE:"off",SESSION_SECRET:"a".repeat(64),DATABASE_URL:"postgresql://vock_rehearsal_runtime:"+"b".repeat(64)+"@db:5432/vock_vps_rehearsal?schema=public&connection_limit=5"};
test("accepts isolated rehearsal",()=>assert.equal(validateRehearsal(env),true));
for(const [name,patch] of Object.entries({
 "requires opt-in":{VOCK_VPS_REHEARSAL:undefined},
 "rejects Vercel":{VERCEL_ENV:"production"},
 "rejects Neon":{DATABASE_URL:env.DATABASE_URL.replace("@db:","@prod.neon.tech:")},
 "rejects database owner":{DATABASE_URL:env.DATABASE_URL.replace("vock_rehearsal_runtime","postgres")},
 "rejects other database":{DATABASE_URL:env.DATABASE_URL.replace("vock_vps_rehearsal","neondb")},
 "rejects injected host option":{DATABASE_URL:env.DATABASE_URL+"&host=prod.neon.tech"},
 "rejects weak secret":{SESSION_SECRET:"short"},
 "rejects live email":{ACCOUNT_EMAIL_MODE:"live"},
 "rejects blob credentials":{BLOB_READ_WRITE_TOKEN:"synthetic"},
 "rejects cloud load tests":{VOCK_STAGING_RELEASE_TEST:"1"}
}))test(name,()=>assert.throws(()=>validateRehearsal({...env,...patch})));
