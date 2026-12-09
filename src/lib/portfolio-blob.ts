import {issueSignedToken,presignUrl,get,del} from "@vercel/blob";
import {type MediaMime,matchesMediaHeader} from "./portfolio-upload-rules";
import {localPortfolioEnabled,localPortfolioReady,localUploadUrl,verifyLocalAsset,removeLocalAsset} from "./local-portfolio";
const stagingStore="store_KjiI4asl4cCsKN3P";
export function storageReady(env=process.env){
 if(localPortfolioEnabled(env))return localPortfolioReady();
 const id=env.VOCK_PORTFOLIO_STORE_ID;
 // Never use the same storage for a staging and production build.
 return Boolean(id&&(!env.BLOB_STORE_ID||env.BLOB_STORE_ID===id)&&(env.VERCEL_ENV==="preview"?id===stagingStore&&env.VERCEL_GIT_COMMIT_REF==="vock-portfolio-v2":env.VERCEL_ENV==="production"&&id!==stagingStore));
}
function requireStorage(){if(!storageReady())throw Error("Portfolio storage is not connected to this environment");}
export async function makeUploadUrl(pathname:string,mime:MediaMime,bytes:number,validUntil:number){
 if(localPortfolioEnabled())return localUploadUrl(pathname);
 requireStorage();const token=await issueSignedToken({storeId:process.env.VOCK_PORTFOLIO_STORE_ID,pathname,operations:["put"],validUntil,allowedContentTypes:[mime],maximumSizeInBytes:bytes});
 const {presignedUrl}=await presignUrl(token,{access:"private",pathname,operation:"put",validUntil,allowedContentTypes:[mime],maximumSizeInBytes:bytes,allowOverwrite:false,addRandomSuffix:false});
 return presignedUrl;
}
export async function makeReadUrl(pathname:string,minutes=10){
 if(localPortfolioEnabled())throw Error("Use the authorized local media route");
 requireStorage();const validUntil=Date.now()+minutes*60000;
 const token=await issueSignedToken({storeId:process.env.VOCK_PORTFOLIO_STORE_ID,pathname,operations:["get"],validUntil});
 const {presignedUrl}=await presignUrl(token,{access:"private",pathname,operation:"get",validUntil});
 return presignedUrl;
}
export async function verifyAsset(pathname:string,mime:MediaMime,expectedBytes:number){
 if(localPortfolioEnabled())return verifyLocalAsset(pathname,mime,expectedBytes);
 requireStorage();
 // Read directly through the authenticated private Blob SDK, not a second delegated URL.
 const result=await get(pathname,{storeId:process.env.VOCK_PORTFOLIO_STORE_ID,access:"private",useCache:false});
 if(!result||result.statusCode!==200||!result.stream){console.warn("portfolio.verify.not_readable");return false;}
 const meta=result.blob;
 const reader=result.stream.getReader();let bytes=new Uint8Array(0);
 try{
  if(meta.size!==expectedBytes){console.warn("portfolio.verify.size_mismatch",{expectedBytes,actualBytes:meta.size});return false;}
  if(meta.contentType?.split(";")[0].trim().toLowerCase()!==mime||meta.pathname!==pathname){console.warn("portfolio.verify.metadata_mismatch");return false;}
  while(bytes.length<32){const {done,value}=await reader.read();if(done)break;if(value){const next=new Uint8Array(Math.min(32,bytes.length+value.length));next.set(bytes);next.set(value.slice(0,next.length-bytes.length),bytes.length);bytes=next;}}
  const valid=matchesMediaHeader(mime,bytes);if(!valid)console.warn("portfolio.verify.invalid_header");return valid;
 }finally{try{await reader.cancel();}catch{/* Cancellation after reading sufficient bytes must not invalidate a valid file. */}}
}
export async function removeAssetFile(pathname:string){if(localPortfolioEnabled())return removeLocalAsset(pathname);requireStorage();await del(pathname,{storeId:process.env.VOCK_PORTFOLIO_STORE_ID});}
