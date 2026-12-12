import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

// This is a rehearsal-only contract. Do not reuse it for public production.
export function validateRehearsal(env) {
  if(env.VOCK_VPS_REHEARSAL!=="1"||env.NODE_ENV!=="production"||env.VERCEL||env.VERCEL_ENV||env.VERCEL_GIT_COMMIT_REF)throw Error("Not an isolated VPS rehearsal");
  if(!/^[0-9a-f]{64}$/.test(env.SESSION_SECRET??""))throw Error("Use a fresh 32-byte hex session secret");
  if(env.ACCOUNT_EMAIL_MODE!=="off"||env.ACCOUNT_EMAIL_API_KEY||env.ACCOUNT_EMAIL_FROM||env.ACCOUNT_RECOVERY_ORIGIN||env.ACCOUNT_EMAIL_TEST_RECIPIENT||env.BLOB_READ_WRITE_TOKEN||env.BLOB_STORE_ID||env.VOCK_PORTFOLIO_STORE_ID)throw Error("External email or storage must remain disconnected");
  if(Object.keys(env).some(k=>/^VOCK_STAGING_.*(?:QA|TEST|RACE)/.test(k)&&env[k]))throw Error("Cloud QA flags forbidden");
  let u;try{u=new URL(env.DATABASE_URL??"")}catch{throw Error("Invalid database URL")}
  if(u.protocol!=="postgresql:"||u.hostname!=="db"||u.port!=="5432"||u.pathname!=="/vock_vps_rehearsal"||u.username!=="vock_rehearsal_runtime"||!/^[0-9a-f]{64}$/.test(u.password)||u.hash||u.search!=="?schema=public&connection_limit=5")throw Error("Only the dedicated isolated local database is permitted");
  return true;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{validateRehearsal(process.env);console.log("Isolated VPS environment verified.");}
  catch{console.error("VPS rehearsal refused: verify private local configuration.");process.exitCode=1;}
}
