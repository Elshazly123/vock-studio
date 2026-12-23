import {egyptPhone,utilityRateFloor,monthlyCap} from "./whatsapp-policy";
export function whatsappConfig(){
 const mode=process.env.WHATSAPP_SEND_MODE;
 const accessToken=process.env.WHATSAPP_ACCESS_TOKEN??"",phoneId=process.env.WHATSAPP_PHONE_NUMBER_ID??"",wabaId=process.env.WHATSAPP_WABA_ID??"",appSecret=process.env.WHATSAPP_APP_SECRET??"",verifyToken=process.env.WHATSAPP_VERIFY_TOKEN??"";
 const version=process.env.WHATSAPP_GRAPH_VERSION??"", rate=Number(process.env.WHATSAPP_UTILITY_RATE_MICROS),testRecipient=egyptPhone(process.env.WHATSAPP_TEST_RECIPIENT);
 const valid=accessToken.length>20&&/^\d+$/.test(phoneId)&&/^\d+$/.test(wabaId)&&appSecret.length>=16&&verifyToken.length>=24&&/^v\d{2}\.0$/.test(version)&&Number.isSafeInteger(rate)&&rate>=utilityRateFloor&&rate<=monthlyCap;
 const enabled=valid&&((mode==="live"&&process.env.VERCEL_ENV==="production"&&process.env.WHATSAPP_COEXISTENCE_VERIFIED==="yes")||(mode==="test"&&process.env.VERCEL_ENV==="preview"&&!!testRecipient));
 return {automatic:process.env.WHATSAPP_CONFIRMATIONS_AUTO==="yes",mode:enabled?(mode as "live"|"test"):"off" as const,accessToken,phoneId,wabaId,appSecret,verifyToken,version,rate:valid?rate:utilityRateFloor,testRecipient};
}
