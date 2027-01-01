import {getAccountSession} from "@/lib/session";
import {assistantJson,readAssistantInput} from "@/lib/ai-assistant-http";
import {takePublicLimit} from "@/lib/public-limits";
import {parseCoreCommand} from "@/lib/bulbul-core-policy";
import {runBulbulCore} from "@/lib/bulbul-core-store";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 try{
  const actor=await getAccountSession();
  if(!actor?.isOwner||actor.mustChangePassword)return assistantJson({error:"forbidden"},403);
  let input;try{input=parseCoreCommand(await readAssistantInput(request))}catch{return assistantJson({error:"invalid_request"},400)}
  if(!input)return assistantJson({error:"invalid_request"},400);
  if(!await takePublicLimit("bulbul-core-"+(input.action==="scan"?"scan":"edit"),actor.id,input.action==="scan"?15:20))return assistantJson({error:"rate_limit"},429);
  const r=await runBulbulCore(actor,input);
  return assistantJson(r.data,r.status);
 }catch{return assistantJson({error:"unavailable"},503)}
}
