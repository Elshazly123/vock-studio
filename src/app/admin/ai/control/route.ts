import {getCurrentUser} from "@/lib/session";
import {managerAllowed} from "@/lib/ai-assistant-policy";
import {assistantJson,readAssistantInput} from "@/lib/ai-assistant-http";
import {applyAiControl,getAiControlView} from "@/lib/ai-foundation-store";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(){try{const user=await getCurrentUser();if(!managerAllowed(user))return assistantJson({error:"forbidden"},403);return assistantJson(await getAiControlView())}catch{return assistantJson({error:"unavailable"},503)}}
export async function POST(request:Request){
 try{
  const user=await getCurrentUser();if(!managerAllowed(user))return assistantJson({error:"forbidden"},403);
  let input:unknown;try{input=await readAssistantInput(request)}catch{return assistantJson({error:"invalid_request"},400)}
  const result=await applyAiControl(input);
  if(result!=="ok")return assistantJson({error:result},result==="conflict"?409:result==="limited"?429:400);
  return assistantJson(await getAiControlView());
 }catch{return assistantJson({error:"unavailable"},503)}
}
