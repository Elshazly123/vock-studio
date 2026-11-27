import { verifyPreviewEnvironment } from "../src/lib/deployment";

try {
  verifyPreviewEnvironment();
  if (process.env.VERCEL_ENV === "preview") console.log("Preview environment identity and TLS settings passed.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Preview environment check failed.");
  process.exitCode = 1;
}
