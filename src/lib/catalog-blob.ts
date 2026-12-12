import {createHash} from "node:crypto";
import {put} from "@vercel/blob";
import {catalogBlobConfig,publicCatalogUrl} from "./catalog-blob-policy";

const sha = (b:Buffer) => createHash("sha256").update(b).digest("hex");

// Opt-in, content addressed, no overwrite. Verify exact bytes before returning a URL.
// Do not log URLs/tokens or fall back silently after a failed cloud write.
export async function storePublicCatalogImage(image:Buffer):Promise<string|null> {
  const config = catalogBlobConfig();
  if (!config) return null;
  if (image.length < 4 || image.length > 512 * 1024 || image[0] !== 255 ||
      image[1] !== 216 || image[2] !== 255 || image.at(-2) !== 255 || image.at(-1) !== 217) {
    throw new Error("Invalid normalized catalog JPEG");
  }
  const digest = sha(image);
  const pathname = "catalog-images/" + digest + ".jpg";
  const expected = config.origin + "/" + pathname;
  if (!publicCatalogUrl(expected)) throw new Error("Invalid catalog destination");
  async function verify() {
    const response = await fetch(expected,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
    if(response.status===404){await response.body?.cancel();return false;}
    if(!response.ok || response.headers.get("content-type")?.split(";")[0].trim()!=="image/jpeg" || !response.body){
      await response.body?.cancel();throw new Error("Catalog verification failed");
    }
    const reader=response.body.getReader();const chunks:Buffer[]=[];let length=0;
    try{
      while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;
        if(length>image.length)throw new Error("Catalog size mismatch");chunks.push(Buffer.from(value));}
      if(length!==image.length||sha(Buffer.concat(chunks))!==digest)throw new Error("Catalog digest mismatch");
      return true;
    }finally{try{await reader.cancel();}catch{}}
  }
  if(await verify())return expected;
  try{
    const stored=await put(pathname,image,{access:"public",token:config.token,addRandomSuffix:false,allowOverwrite:false,contentType:"image/jpeg",cacheControlMaxAge:86400});
    if(stored.url!==expected)throw new Error("Unexpected catalog destination");
  }catch{
    // Identical concurrent upload is permitted only after exact content verification.
    if(await verify())return expected;
    throw new Error("Catalog upload failed");
  }
  if(!await verify())throw new Error("Catalog object not verified");
  return expected;
}
