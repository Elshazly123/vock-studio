import {safeEqual} from "@/lib/whatsapp-policy";
import {drainConfirmationQueue} from "@/lib/whatsapp-queue";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
// Optional recovery scheduler. The endpoint is disabled unless explicitly configured,
// the production hard gate and database automation setting also permit processing.
export async function GET(req:Request){
 const secret=process.env.CRON_SECRET??"";
 if(process.env.VERCEL_ENV!=="production"||process.env.WHATSAPP_QUEUE_WORKER_ENABLED!=="yes"||secret.length<32||!safeEqual(req.headers.get("authorization")??"","Bearer "+secret))return new Response("Forbidden",{status:403});
 return Response.json({reviewed:await drainConfirmationQueue(3)},{headers:{"Cache-Control":"no-store"}});
}
