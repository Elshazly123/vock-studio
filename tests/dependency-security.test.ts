import assert from "node:assert/strict";
import {test} from "node:test";
import {createRequire} from "node:module";
import {dirname,join} from "node:path";
import {existsSync,readFileSync} from "node:fs";

const rootRequire=createRequire(join(process.cwd(),"package.json"));
function packageFile(entry:string,name:string) {
 let dir=dirname(entry);
 for(;;){
  const file=join(dir,"package.json");
  if(existsSync(file)){
   const pkg=JSON.parse(readFileSync(file,"utf8"));
   if(pkg.name===name)return file;
  }
  const parent=dirname(dir);
  if(parent===dir)throw Error("Missing package: "+name);
  dir=parent;
 }
}
test("Blob dependency chain resolves patched Zod instead of a vulnerable nested copy",()=>{
 const blob=packageFile(rootRequire.resolve("@vercel/blob"),"@vercel/blob");
 const oidc=packageFile(createRequire(blob).resolve("@vercel/oidc"),"@vercel/oidc");
 const cli=packageFile(createRequire(oidc).resolve("@vercel/cli-config"),"@vercel/cli-config");
 const direct=packageFile(rootRequire.resolve("zod"),"zod");
 const transit=packageFile(createRequire(cli).resolve("zod"),"zod");
 assert.equal(JSON.parse(readFileSync(transit,"utf8")).version,"4.6.7");
 assert.equal(JSON.parse(readFileSync(direct,"utf8")).version,"4.6.7");
});

test("Next.js and selector parser retain the reviewed security patches",()=>{
 const next=packageFile(rootRequire.resolve("next"),"next");
 const parser=packageFile(rootRequire.resolve("postcss-selector-parser"),"postcss-selector-parser");
 assert.equal(JSON.parse(readFileSync(next,"utf8")).version,"15.5.31");
 assert.equal(JSON.parse(readFileSync(parser,"utf8")).version,"6.1.6");
});
