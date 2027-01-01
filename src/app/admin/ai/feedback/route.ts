import {assistantJson,readAssistantInput} from "@/lib/ai-assistant-http";
import {qualityEvent,validateTicket,votes} from "@/lib/bulbul-quality";
import {getCurrentUser} from "@/lib/session";
export async function POST(request:Request){
 const data=await readAssistantInput(request,512).catch(()=>null) as Record<string,unknown>|null;
 if(!data||Object.keys(data).length!==2||typeof data.token!=="string"||typeof data.vote!=="string"||!votes.some(v=>v===data.vote))return assistantJson({ok:false},400);
 const t=validateTicket(data.token);
 if(!t||t.audience!=="owner"||!(await getCurrentUser())?.isOwner)return assistantJson({ok:false},403);
 try{await qualityEvent(t.audience,t.topic,data.vote,t);return assistantJson({ok:true})}
 catch(e){return assistantJson({ok:false},(e as {code?:string}).code==="P2002"?409:503)}
}
