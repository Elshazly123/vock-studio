import {createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {get,put} from "@vercel/blob";
import {z} from "zod";

const manifestSchema=z.object({
 sourceStoreId:z.literal("store_KjiI4asl4cCsKN3P"),
 assets:z.array(z.object({
  id:z.string().min(1),pathname:z.string().min(1).max(512)
   .refine(p=>!p.startsWith("/")&&!p.includes("..")&&!p.includes("\\")&&!p.includes("?")&&!p.includes("#")&&!p.includes("://")),
  mime:z.enum(["video/mp4","video/webm","image/jpeg","image/png","image/webp"]),
  expectedBytes:z.number().int().positive().max(104857600)
 })).min(1).max(1000)
}).strict();
type Asset=z.infer<typeof manifestSchema>["assets"][number];

export function validateManifest(input:unknown){
 const manifest=manifestSchema.parse(input);
 const paths=new Set(manifest.assets.map(a=>a.pathname)),ids=new Set(manifest.assets.map(a=>a.id));
 if(paths.size!==manifest.assets.length||ids.size!==manifest.assets.length)throw Error("Duplicate asset path or ID");
 const bytes=manifest.assets.reduce((sum,a)=>sum+a.expectedBytes,0);
 return {manifest,bytes};
}
function config(){
 const sourceToken=process.env.VOCK_SOURCE_BLOB_TOKEN;
 const targetToken=process.env.VOCK_TARGET_BLOB_TOKEN;
 const targetStoreId=process.env.VOCK_TARGET_STORE_ID;
 const sourceHost=process.env.VOCK_SOURCE_BLOB_HOST?.toLowerCase();
 const targetHost=process.env.VOCK_TARGET_BLOB_HOST?.toLowerCase();
 const hostOK=(h:string|undefined)=>!!h&&/^[a-z0-9-]+\.private\.blob\.vercel-storage\.com$/.test(h);
 if(!sourceToken||!targetToken||sourceToken===targetToken||!targetStoreId||targetStoreId==="store_KjiI4asl4cCsKN3P"||
 !hostOK(sourceHost)||!hostOK(targetHost)||sourceHost===targetHost)throw Error("Independently verified private stores are required");
 return {sourceToken,targetToken,targetStoreId,sourceHost:sourceHost!,targetHost:targetHost!};
}
type Cfg=ReturnType<typeof config>;

async function load(asset:Asset,token:string,host:string){
 const blob=await get(asset.pathname,{access:"private",token,useCache:false});
 if(!blob)return null;
 if(blob.statusCode!==200||!blob.stream||blob.blob.pathname!==asset.pathname||
 new URL(blob.blob.url).hostname!==host||blob.blob.size!==asset.expectedBytes||
 blob.blob.contentType?.split(";")[0].trim().toLowerCase()!==asset.mime){
  if(blob.stream)await blob.stream.cancel().catch(()=>{});
  throw Error("Private media metadata mismatch");
 }
 const reader=blob.stream.getReader(),hash=createHash("sha256"),chunks:Buffer[]=[];
 let bytes=0;
 try{
  while(true){
   const {value,done}=await reader.read();
   if(done)break;
   if(!value)continue;
   bytes+=value.byteLength;
   if(bytes>asset.expectedBytes)throw Error("Media length exceeds inventory");
   hash.update(value);chunks.push(Buffer.from(value));
  }
 }finally{await reader.cancel().catch(()=>{});}
 if(bytes!==asset.expectedBytes)throw Error("Incomplete media");
 return {data:Buffer.concat(chunks),bytes,sha256:hash.digest("hex")};
}
async function transfer(asset:Asset,cfg:Cfg,apply:boolean){
 const source=await load(asset,cfg.sourceToken,cfg.sourceHost);
 if(!source)throw Error("Source media missing");
 const existing=await load(asset,cfg.targetToken,cfg.targetHost);
 if(existing){
  if(existing.sha256!==source.sha256)throw Error("Existing target differs; never overwrite");
  return {id:asset.id,pathname:asset.pathname,mime:asset.mime,bytes:source.bytes,sha256:source.sha256,status:"already_verified"};
 }
 if(!apply)return {id:asset.id,pathname:asset.pathname,mime:asset.mime,bytes:source.bytes,sha256:source.sha256,status:"missing_target"};
 const written=await put(asset.pathname,source.data,{access:"private",token:cfg.targetToken,
  contentType:asset.mime,allowOverwrite:false,addRandomSuffix:false,multipart:source.bytes>5*1024*1024});
 if(written.pathname!==asset.pathname||new URL(written.url).hostname!==cfg.targetHost)throw Error("Unexpected target store");
 const copied=await load(asset,cfg.targetToken,cfg.targetHost);
 if(!copied||copied.sha256!==source.sha256)throw Error("Target SHA-256 verification failed");
 return {id:asset.id,pathname:asset.pathname,mime:asset.mime,bytes:source.bytes,sha256:source.sha256,status:"copied_verified"};
}
async function main(){
 const [mode,manifestPath,receiptPath]=process.argv.slice(2);
 if(!["--verify","--apply"].includes(mode)||!manifestPath||!receiptPath||manifestPath===receiptPath)throw Error("Usage: tsx scripts/copy-portfolio-media.ts --verify|--apply manifest.json receipt.json");
 // Never run from a build, deployment, or API route.
 if(process.env.VERCEL==="1"||process.env.CI==="true")throw Error("Operator-only local migration");
 const {manifest,bytes}=validateManifest(JSON.parse(await readFile(manifestPath,"utf8")));
 const cfg=config(),apply=mode==="--apply";
 // Operator must confirm actual billing allowance and write budget independently.
 const maxBytes=Number(process.env.VOCK_MEDIA_APPROVED_MAX_BYTES);
 if(!Number.isSafeInteger(maxBytes)||maxBytes<bytes||process.env.VOCK_MEDIA_COPY_APPROVED!=="YES")throw Error("Explicit transfer/usage approval and bounded byte budget required");
 // Refuse to overwrite any existing receipt, even before transfer.
 const receipt=await import("node:fs/promises").then(fs=>fs.open(receiptPath,"wx",0o600));
 const results=[];
 try{
  for(const a of manifest.assets)results.push(await transfer(a,cfg,apply));
  await receipt.writeFile(JSON.stringify({format:"vock-media-copy-v1",sourceStoreId:manifest.sourceStoreId,targetStoreId:cfg.targetStoreId,mode,verifiedAt:new Date().toISOString(),results},null,2));
 }finally{await receipt.close();}
 console.log(JSON.stringify({assets:results.length,bytes,verified:results.filter(x=>x.status!=="missing_target").length,missing:results.filter(x=>x.status==="missing_target").length}));
 if(results.some(x=>x.status==="missing_target"))process.exitCode=2;
}
if(process.argv[1]?.replaceAll("\\","/").endsWith("/scripts/copy-portfolio-media.ts")){
 main().catch(()=>{console.error("Media copy stopped. No source files deleted or target files overwritten. Inspect the private operator environment and retry with a new receipt.");process.exitCode=1;});
}
