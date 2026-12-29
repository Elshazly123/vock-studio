import {getAccountSession} from "@/lib/session";
import {assistantJson,readAssistantInput} from "@/lib/ai-assistant-http";
import {takePublicLimit} from "@/lib/public-limits";
import {parseOperationCommand,workModules} from "@/lib/bulbul-operations-policy";
import {runBulbulOperations} from "@/lib/bulbul-operations-store";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 try{
  const actor=await getAccountSession();
  if(!actor||actor.mustChangePassword||!workModules(actor).length)return assistantJson({error:"forbidden"},403);
  let input;try{input=parseOperationCommand(await readAssistantInput(request))}catch{return assistantJson({error:"invalid_request"},400)}
  if(!input)return assistantJson({error:"invalid_request"},400);
  if(!await takePublicLimit("bulbul-ops-"+(input.action==="view"?"view":"edit"),actor.id,30))return assistantJson({error:"rate_limit"},429);
  const r=await runBulbulOperations(actor,input);
  return assistantJson(r.data,r.status);
 }catch{return assistantJson({error:"unavailable"},503)}
}
