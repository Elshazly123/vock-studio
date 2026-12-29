import {timingSafeEqual} from "node:crypto";
import {assistantJson} from "@/lib/ai-assistant-http";
import {scheduleConfigured} from "@/lib/bulbul-operations-policy";
import {runBulbulScheduled} from "@/lib/bulbul-core-store";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
export async function POST(request:Request){
 // Authentication is independent of browser sessions. Never accept an auth token in the URL.
 if(!scheduleConfigured(process.env))return assistantJson({error:"unavailable"},403);
 const expected=Buffer.from("Bearer "+process.env.CRON_SECRET),received=Buffer.from(request.headers.get("authorization")??"");
 if(expected.length!==received.length||!timingSafeEqual(expected,received))return assistantJson({error:"forbidden"},401);
 try{const r=await runBulbulScheduled();return assistantJson(r.data,r.status)}
 catch{return assistantJson({error:"unavailable"},503)}
}
