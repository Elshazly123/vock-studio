import { verifyPreviewEnvironment } from "../src/lib/deployment";
import { runStagingCapacityRace } from "./staging-capacity-race";
import { runStagingPricingQA } from "./staging-pricing-qa";

async function main() {
  verifyPreviewEnvironment();
  if (process.env.VERCEL_ENV === "preview") console.log("Preview environment identity and TLS settings passed.");
  await runStagingCapacityRace();
  await runStagingPricingQA();
}
main().catch(() => {
  console.error("Preview environment or explicitly enabled staging race test failed.");
  process.exitCode = 1;
});
