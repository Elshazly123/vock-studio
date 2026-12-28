import {egyptPhone,utilityRateFloor,monthlyCap} from "./whatsapp-policy";
export function whatsappConfig(env:NodeJS.ProcessEnv=process.env){
 const mode=env.WHATSAPP_SEND_MODE;
 const accessToken=env.WHATSAPP_ACCESS_TOKEN??"",phoneId=env.WHATSAPP_PHONE_NUMBER_ID??"",wabaId=env.WHATSAPP_WABA_ID??"",appSecret=env.WHATSAPP_APP_SECRET??"",verifyToken=env.WHATSAPP_VERIFY_TOKEN??"";
 const version=env.WHATSAPP_GRAPH_VERSION??"",rate=Number(env.WHATSAPP_UTILITY_RATE_MICROS),testRecipient=egyptPhone(mode==="production_test"?env.WHATSAPP_PRODUCTION_TEST_RECIPIENT:env.WHATSAPP_TEST_RECIPIENT);
 const webhookCredentials=/^\d+$/.test(phoneId)&&/^\d+$/.test(wabaId)&&appSecret.length>=16&&verifyToken.length>=24;
 const valid=webhookCredentials&&accessToken.length>20&&/^v\d{2}\.0$/.test(version)&&Number.isSafeInteger(rate)&&rate>=utilityRateFloor&&rate<=monthlyCap;
 const verifiedProduction=env.VERCEL_ENV==="production"&&env.WHATSAPP_COEXISTENCE_VERIFIED==="yes";
 const enabled=valid&&((mode==="live"&&verifiedProduction)||(mode==="test"&&env.VERCEL_ENV==="preview"&&!!testRecipient)||(mode==="production_test"&&verifiedProduction&&env.WHATSAPP_WEBHOOK_ENABLED==="yes"&&env.WHATSAPP_CONFIRMATIONS_AUTO==="no"&&!!testRecipient&&rate>=4000));
 // Allow authenticated inbound delivery/opt-out events before enabling any outbound sends.
 // An explicit production-only opt-in and verified coexistence are required.
 const webhookEnabled=enabled||(verifiedProduction&&webhookCredentials&&env.WHATSAPP_WEBHOOK_ENABLED==="yes");
 const productionDiagnosticRetry=enabled&&mode==="production_test"&&env.WHATSAPP_PRODUCTION_TEST_DIAGNOSTIC_RETRY==="yes";
 return {productionDiagnosticRetry,productionPermissionRetry:!productionDiagnosticRetry&&enabled&&mode==="production_test"&&env.WHATSAPP_PRODUCTION_TEST_PERMISSION_RETRY==="yes",automatic:enabled&&mode==="live"&&env.WHATSAPP_CONFIRMATIONS_AUTO==="yes",mode:enabled?(mode as "live"|"test"|"production_test"):"off" as const,webhookEnabled,accessToken,phoneId,wabaId,appSecret,verifyToken,version,rate:valid?rate:utilityRateFloor,testRecipient};
}
