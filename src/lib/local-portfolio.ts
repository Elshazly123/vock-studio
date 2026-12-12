import {accessSync, constants, lstatSync} from "node:fs";
import {mediaFile,writeMedia,verifyMedia,readMedia,deleteMedia} from "./local-media.mjs";
import {matchesMediaHeader,MIME_TYPES,type MediaMime} from "./portfolio-upload-rules";
const root="/var/lib/vock-media";
export function localPortfolioEnabled(env:Record<string,string|undefined>=process.env){
 return env.VOCK_VPS_REHEARSAL==="1"&&!env.VERCEL&&!env.VERCEL_ENV&&!env.VERCEL_GIT_COMMIT_REF&&!env.BLOB_READ_WRITE_TOKEN&&!env.BLOB_STORE_ID&&!env.VOCK_PORTFOLIO_STORE_ID;
}
export function localPortfolioReady(){
 if(!localPortfolioEnabled())return false;
 try{if(!lstatSync(root).isDirectory())return false;accessSync(root,constants.R_OK|constants.W_OK|constants.X_OK);return true;}catch{return false;}
}
function requireLocal(){if(!localPortfolioReady())throw Error("Isolated media storage unavailable");}
function header(mime:string,bytes:Uint8Array){return MIME_TYPES.includes(mime as MediaMime)&&matchesMediaHeader(mime as MediaMime,bytes);}
export function localUploadUrl(pathname:string){
 requireLocal();mediaFile(root,pathname);
 const id=pathname.split("/")[2].split(".")[0];
 return "/portfolio/upload/"+id;
}
export async function uploadLocalAsset(pathname:string,mime:string,bytes:number,expires:number,body:ReadableStream<Uint8Array>|null){requireLocal();return writeMedia(root,pathname,mime,bytes,expires,body,header);}
export async function verifyLocalAsset(pathname:string,mime:string,bytes:number){requireLocal();return verifyMedia(root,pathname,mime,bytes,header);}
export async function readLocalAsset(pathname:string,mime:string,bytes:number,request:Request,headers:HeadersInit){requireLocal();return readMedia(root,pathname,mime,request.headers.get("range"),headers,bytes);}
export async function removeLocalAsset(pathname:string){requireLocal();return deleteMedia(root,pathname);}
