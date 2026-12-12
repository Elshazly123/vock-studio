import assert from "node:assert/strict";
import {test} from "node:test";
import {catalogBlobConfig,publicCatalogUrl} from "../src/lib/catalog-blob-policy";
const preview="https://previewstore123.public.blob.vercel-storage.com";
const production="https://productionstore123.public.blob.vercel-storage.com";
const path="/catalog-images/"+"a".repeat(64)+".jpg";
const env={VOCK_CATALOG_STORAGE:"public-blob",VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:"vock-portfolio-v2",VOCK_CATALOG_PREVIEW_ORIGIN:preview,VOCK_CATALOG_PRODUCTION_ORIGIN:production,VOCK_CATALOG_BLOB_TOKEN:"vercel_blob_rw_previewstore123_synthetic"};
test("disabled by default, no cloud storage activation",()=>assert.equal(catalogBlobConfig({}),null));
test("only exact content addressed public image URLs bypass optimizer",()=>{
 assert.equal(publicCatalogUrl(preview+path),true);
 for(const bad of [preview+path+"?x=1",preview+path+"#x",preview+"/private/"+path,preview.replace("https:","http:")+path,preview.replace(".public.",".private.")+path,preview+".evil.test"+path,"https://u:p@previewstore123.public.blob.vercel-storage.com"+path,preview+"/catalog-images/other.jpg"])assert.equal(publicCatalogUrl(bad),false);
});
test("preview is isolated from production and private storage",()=>{
 assert.equal(catalogBlobConfig(env)?.origin,preview);
 for(const bad of [{VOCK_CATALOG_PRODUCTION_ORIGIN:preview},{VERCEL_ENV:"production"},{VERCEL_GIT_COMMIT_REF:"main"},{VOCK_VPS_REHEARSAL:"1"},{VOCK_CATALOG_BLOB_TOKEN:"vercel_blob_rw_productionstore123_synthetic"},{BLOB_READ_WRITE_TOKEN:env.VOCK_CATALOG_BLOB_TOKEN},{VOCK_CATALOG_BLOB_TOKEN:"wrong"}])assert.throws(()=>catalogBlobConfig({...env,...bad}));
 assert.equal(catalogBlobConfig({...env,VERCEL_ENV:"production",VERCEL_GIT_COMMIT_REF:"main",VOCK_CATALOG_BLOB_TOKEN:"vercel_blob_rw_productionstore123_synthetic"})?.origin,production);
});
