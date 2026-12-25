// Browser reports are untrusted. Never log URLs, samples, headers, user IDs,
// query strings or original payloads. This is preview-only telemetry.
export const CSP_REPORT_LIMIT_BYTES = 8192;
const directives = new Set([
 "default-src","script-src","script-src-elem","script-src-attr","style-src",
 "style-src-elem","style-src-attr","img-src","font-src","connect-src","media-src",
 "frame-src","frame-ancestors","child-src","worker-src","object-src","base-uri","form-action"
]);
export function cspReportsEnabled(env:Record<string,string|undefined>=process.env){
 return env.VERCEL_ENV==="preview"&&env.VOCK_CSP_REPORTS==="1";
}
export function sanitizeCspDirective(value:unknown):string|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const body=(value as Record<string,unknown>)["csp-report"];
 if(!body||typeof body!=="object"||Array.isArray(body))return null;
 const d=(body as Record<string,unknown>)["effective-directive"];
 return typeof d==="string"&&directives.has(d)?d:null;
}
export async function parseCspReport(request:Request):Promise<{status:number;directive?:string}>{
 if(request.headers.get("sec-fetch-site")==="cross-site"||request.headers.get("sec-fetch-site")==="same-site")return {status:403};
 const mime=request.headers.get("content-type")?.split(";",1)[0].trim().toLowerCase();
 if(mime!=="application/csp-report")return {status:415};
 const length=request.headers.get("content-length");
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>CSP_REPORT_LIMIT_BYTES))return {status:413};
 if(!request.body)return {status:400};
 const reader=request.body.getReader(),chunks:Uint8Array[]=[];
 let total=0;
 try {
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   total+=value.byteLength;
   if(total>CSP_REPORT_LIMIT_BYTES){await reader.cancel();return {status:413};}
   chunks.push(value);
  }
  const directive=sanitizeCspDirective(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  return directive?{status:204,directive}:{status:400};
 }catch{return {status:400};}
 finally{reader.releaseLock();}
}
