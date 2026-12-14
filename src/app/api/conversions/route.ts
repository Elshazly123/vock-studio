import {recordConversionVisit} from "@/lib/conversion-actions";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"};
export async function POST(request:Request){
 const origin=request.headers.get("origin");
 const host=request.headers.get("host");
 const fetchSite=request.headers.get("sec-fetch-site");
 if(!origin||!host||fetchSite==="cross-site"||fetchSite==="same-site")return Response.json({ok:false},{status:403,headers});
 try{
  const source=new URL(origin);
  if(source.host!==host||!["http:","https:"].includes(source.protocol))return Response.json({ok:false},{status:403,headers});
 }catch{return Response.json({ok:false},{status:403,headers});}
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return Response.json({ok:false},{status:415,headers});
 const size=Number(request.headers.get("content-length"));
 if(!Number.isInteger(size)||size<1||size>512||!request.body)return Response.json({ok:false},{status:413,headers});
 try{
  const reader=request.body.getReader();let length=0;const chunks:Uint8Array[]=[];
  while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>512){await reader.cancel();return Response.json({ok:false},{status:413,headers});}chunks.push(value);}
  const raw=Buffer.concat(chunks).toString("utf8");
  return Response.json({ok:await recordConversionVisit(JSON.parse(raw))},{headers});
 }catch{return Response.json({ok:false},{status:400,headers});}
}
