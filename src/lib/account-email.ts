import {providerFailureCode} from "./incident-policy";
import { ADMIN_ORIGIN, PUBLIC_ORIGIN } from "./admin-host";

type DeliveryEnv = Record<string, string | undefined>;

export function accountEmailConfig(recipient: string, env: DeliveryEnv = process.env) {
  const mode = env.ACCOUNT_EMAIL_MODE;
  if (mode === "test") {
    if (!env.ACCOUNT_EMAIL_TEST_RECIPIENT || recipient.toLowerCase() !== env.ACCOUNT_EMAIL_TEST_RECIPIENT.trim().toLowerCase()) return null;
  } else if (mode !== "live" || env.NODE_ENV !== "production" || env.VERCEL_ENV !== "production") {
    return null;
  }
  if (!env.ACCOUNT_EMAIL_API_KEY || !env.ACCOUNT_EMAIL_FROM || !env.ACCOUNT_RECOVERY_ORIGIN) return null;
  try {
    const origin = new URL(env.ACCOUNT_RECOVERY_ORIGIN);
    if (origin.protocol !== "https:" || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) return null;
    return { origin: mode === "live" && origin.origin === PUBLIC_ORIGIN ? ADMIN_ORIGIN : origin.origin, apiKey: env.ACCOUNT_EMAIL_API_KEY, from: env.ACCOUNT_EMAIL_FROM };
  } catch { return null; }
}

async function mailIncident(code:string){
  // Logging cannot change the apparent outcome or expose an account address.
  try {const {recordIncidentCode}=await import("./incidents"); await recordIncidentCode("email.send",code);}
  catch {console.error(JSON.stringify({type:"vock.incident",operation:"email.send",code}));}
}
export async function sendAccountLink(config: NonNullable<ReturnType<typeof accountEmailConfig>>, recipient: string, purpose: "reset" | "verify_email", token: string) {
  const path = purpose === "reset" ? "/admin/reset-password" : "/admin/account/verify";
  const link = `${config.origin}${path}#token=${encodeURIComponent(token)}`;
  const subject = purpose === "reset" ? "VOCK Studio password recovery" : "VOCK Studio recovery email verification";
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: config.from, to: [recipient], subject,
        text: `${subject}\n\n${link}\n\nThis link expires in 15 minutes. If you did not request it, you can ignore this message.\nتنتهي صلاحية الرابط خلال ١٥ دقيقة. إذا لم تطلبه، يمكنك تجاهل هذه الرسالة.`,
      }),
      cache: "no-store", signal: AbortSignal.timeout(5000), redirect: "error",
    });
    if(!response.ok)await mailIncident(providerFailureCode(response.status));
    return response.ok;
  } catch { await mailIncident("provider_unavailable");return false; }
}
