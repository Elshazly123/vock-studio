import {createHash} from "node:crypto";
import {constants} from "node:fs";
import {open} from "node:fs/promises";
import {mediaFile,writeMedia} from "./local-media.mjs";
import {localPortfolioEnabled,localPortfolioReady} from "./local-portfolio";
import {matchesMediaHeader} from "./portfolio-upload-rules";
import {storePublicCatalogImage} from "./catalog-blob";
const root="/var/lib/vock-media";
const sha=(b:Buffer)=>createHash("sha256").update(b).digest("hex");
const valid=(b:Buffer)=>b.length>3&&b.length<=512*1024&&matchesMediaHeader("image/jpeg",b)&&b.at(-2)===255&&b.at(-1)===217;
function pathFor(id:string){if(!/^[a-f0-9]{64}$/.test(id))throw Error("Invalid catalog asset");return "portfolio/catalog/"+id+".jpg";}
async function load(id:string){
 const h=await open(mediaFile(root,pathFor(id)),constants.O_RDONLY|constants.O_NOFOLLOW);
 try{const s=await h.stat();if(!s.isFile()||s.size<4||s.size>512*1024)throw Error("Invalid catalog file");const b=await h.readFile();if(!valid(b)||sha(b)!==id)throw Error("Catalog digest mismatch");return b;}finally{await h.close();}
}
export async function storeCatalogImage(image:Buffer){
 if(!localPortfolioEnabled())return (await storePublicCatalogImage(image)) ?? ("data:image/jpeg;base64,"+image.toString("base64"));
 if(!localPortfolioReady()||!valid(image))throw Error("Catalog storage unavailable");
 const id=sha(image),pathname=pathFor(id);
 try{await writeMedia(root,pathname,"image/jpeg",image.length,Date.now()+30000,new Response(new Uint8Array(image)).body,(_mime,bytes)=>matchesMediaHeader("image/jpeg",bytes));}catch(e){try{await load(id);}catch{throw e;}}
 await load(id);
 return "/catalog-media/"+id+".jpg";
}
export async function catalogImage(id:string){
 if(!localPortfolioEnabled()||!localPortfolioReady())return new Response(null,{status:404});
 try{const b=await load(id);return new Response(new Uint8Array(b),{headers:{"Content-Type":"image/jpeg","Content-Length":String(b.length),"X-Content-Type-Options":"nosniff","Cache-Control":"public, max-age=31536000, immutable"}});}catch{return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});}
}
