import {NextResponse} from "next/server";
import {getAccountSession} from "@/lib/session";
import {ADMIN_ORIGIN} from "@/lib/admin-host";
import {canAnalyzeTopic,canUseAiManager,managerModelReady} from "@/lib/ai-manager-policy";
import {readManagerSnapshot} from "@/lib/ai-manager-data";
import {reserveManagerAnalysis,generateManagerAdvice} from "@/lib/ai-manager-model";
export const dynamic="force-dynamic";
export const maxDuration=45;
const json=(data:object,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(req:Request){
 const user=await getAccountSession();
 if(!user||user.mustChangePassword||!canUseAiManager(user))return json({error:"forbidden"},403);
 const host=req.headers.get("host");
 const origin=process.env.VERCEL_ENV==="production"?ADMIN_ORIGIN:host?(process.env.VERCEL_ENV==="preview"?"https://":"http://")+host:null;
 if(!origin||req.headers.get("origin")!==origin||!req.headers.get("content-type")?.startsWith("application/json"))return json({error:"forbidden"},403);
 if(!managerModelReady())return json({error:"disabled"},503);
 let body:unknown;
 try{const raw=await req.text();if(raw.length>200)return json({error:"invalid"},400);body=JSON.parse(raw)}catch{return json({error:"invalid"},400)}
 if(!body||typeof body!=="object"||!("topic" in body)||!canAnalyzeTopic(user,body.topic)||!("locale" in body)||(body.locale!=="ar"&&body.locale!=="en"))return json({error:"invalid"},400);
 try{
  const snapshot=await readManagerSnapshot(user);
  if(!await reserveManagerAnalysis())return json({error:"quota"},429);
  const answer=await generateManagerAdvice(snapshot,body.topic,body.locale,process.env.VERCEL_OIDC_TOKEN!);
  return json({answer,asOf:snapshot.asOf});
 }catch{return json({error:"unavailable"},503)}
}
