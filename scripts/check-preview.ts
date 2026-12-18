import {runStagingV3QA} from "./staging-v3-qa";
import {checkProductionReadiness} from "./check-production";
import { verifyPreviewEnvironment } from "../src/lib/deployment";
import { runStagingCapacityRace } from "./staging-capacity-race";
import { runStagingPricingQA } from "./staging-pricing-qa";
import { runStagingStabilityQA } from "./staging-stability-qa";
import { runStagingAntispamQA } from "./staging-antispam-qa";
import { runStagingLoadQA } from "./staging-load-qa";
import {runStagingReleaseQA} from "./staging-release-qa";
import {runStagingWriteLoadQA} from "./staging-write-load-qa";

async function main() {
  verifyPreviewEnvironment();
  await checkProductionReadiness();
  if (process.env.VERCEL_ENV === "preview") console.log("Preview environment identity and TLS settings passed.");
  await runStagingV3QA();
  await runStagingCapacityRace();
  await runStagingPricingQA();
  await runStagingStabilityQA();
  await runStagingAntispamQA();
  await runStagingLoadQA();
  await runStagingReleaseQA();
  await runStagingWriteLoadQA();
}
main().catch((error: unknown) => {
  if(process.env.VOCK_STAGING_RELEASE_TEST==="20261204"&&error instanceof Error){const line=error.stack?.split("\n").find(l=>l.includes("staging-release-qa.ts"));const location=line?.match(/staging-release-qa\.ts:\d+:\d+/)?.[0];console.error("Release QA diagnostic:",error.name,typeof (error as {code?:unknown}).code==="string"&&/^P\d{4}$/.test((error as Error & {code:string}).code)?(error as Error & {code:string}).code:"",location??"no fixture location");}

  console.error("Deployment environment or explicitly enabled QA check failed.");
  process.exitCode = 1;
});
