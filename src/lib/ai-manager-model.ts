import {prisma} from "./prisma";
import {dailyAnalysisLimit,modelId,projectModelFacts,topicInstructions,type ManagerSnapshot,type ManagerTopic} from "./ai-manager-policy";
// Project-wide atomic daily request quota. No business records are changed by analysis.
export async function reserveManagerAnalysis(now=new Date()){
 const day=now.toISOString().slice(0,10),end=new Date(day+"T00:00:00.000Z");end.setUTCDate(end.getUTCDate()+1);
 const id="ai-manager-day:"+day;
 const rows=await prisma.$queryRaw<{hits:number}[]>`
  INSERT INTO public."AccountRateLimit" AS quota (id,hits,"expiresAt") VALUES (${id},1,${end})
  ON CONFLICT (id) DO UPDATE SET hits=quota.hits+1
  WHERE quota.hits<${dailyAnalysisLimit} RETURNING hits`;
 return rows.length>0;
}
export async function generateManagerAdvice(snapshot:ManagerSnapshot,topic:ManagerTopic,locale:"ar"|"en",token:string,fetcher:typeof fetch=fetch){
 const facts=projectModelFacts(snapshot,topic);
 if(Buffer.byteLength(facts,"utf8")>10000)throw Error("Analysis data limit");
 const system="You are VOCK Studio's read-only management adviser. Use only the aggregate verified facts supplied in the message. Do not invent costs, revenue, profits, customer details, occupancy rates, trends, or causes. Distinguish observations from suggestions. Missing or zero tracked analytics do not prove no traffic; recorded incidents are not proof of a current outage. Give specific priorities, not commands to change data or contact customers. No tools or actions are available. Answer in "+(locale==="ar"?"Egyptian Arabic":"English")+". Use short paragraphs and bullets; at most 3 recommendations. The advice is not a verified factual source.";
 const response=await fetcher("https://ai-gateway.vercel.sh/v1/chat/completions",{method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000),
  headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
  body:JSON.stringify({model:modelId,messages:[{role:"system",content:system},{role:"user",content:topicInstructions[topic]+"\nAggregate facts (JSON): "+facts}],max_tokens:600,stream:false,temperature:0.2})});
 // No automatic retry or raw provider response in the UI/logs.
 if(!response.ok)throw Error("Model unavailable");
 const payload:unknown=await response.json();
 if(!payload||typeof payload!=="object"||!("choices" in payload)||!Array.isArray(payload.choices)||!payload.choices.length)throw Error("Invalid model response");
 const choice=payload.choices[0],answer=choice?.message?.content;
 if(choice?.finish_reason!=="stop"||typeof answer!=="string"||!answer.trim()||answer.length>10000)throw Error("Incomplete model response");
 return answer.trim();
}
