"use server";
import {z} from "zod";
import sharp from "sharp";
import {getCurrentUser} from "./session";
import {prisma} from "./prisma";
import {normalizeReceipt} from "./receipt";
import {storeCatalogImage} from "./local-catalog";
import {revalidateTag,revalidatePath} from "next/cache";
import {PUBLIC_HOME_MEDIA_TAG} from "./public-cache-policy";
import {INSTAGRAM_LIMIT,INSTAGRAM_SHOWCASE_TAG,MAX_COVER_BYTES,normalizeInstagramPostUrl,validInstagramCover} from "./instagram-showcase";
import {readInstagramState,presentInstagramState,persistInstagramState} from "./instagram-showcase-store";

async function authorize(){const u=await getCurrentUser();if(!u?.canSettings)throw Error("Unauthorized");}
const revisionSchema=z.string().regex(/^[a-f0-9]{64}$/);
function refresh(){revalidateTag(INSTAGRAM_SHOWCASE_TAG);revalidateTag(PUBLIC_HOME_MEDIA_TAG);revalidatePath("/");}
function verifiedUrl(input:unknown){const url=normalizeInstagramPostUrl(input);if(!url)throw Error("Invalid Instagram post link");return url;}
export async function loadInstagramShowcaseAdmin(){
 await authorize();return presentInstagramState(await readInstagramState());
}
export async function saveInstagramShowcaseLinks(input:unknown,expected:unknown){
 await authorize();const revision=revisionSchema.parse(expected);
 const links=z.array(z.string().max(2048)).max(INSTAGRAM_LIMIT).parse(input).map(verifiedUrl);
 if(new Set(links).size!==links.length)throw Error("Duplicate post");
 const result=await prisma.$transaction(async tx=>{
  const current=await readInstagramState(tx);if(current.revision!==revision)throw Error("Settings changed; reload.");
  return persistInstagramState(tx,current,links,current.covers);
 });
 refresh();return result;
}
export async function uploadInstagramShowcaseCover(inputUrl:unknown,value:unknown,expected:unknown){
 await authorize();const revision=revisionSchema.parse(expected),url=verifiedUrl(inputUrl);
 const before=await readInstagramState();
 if(before.revision!==revision||!before.links.includes(url))throw Error("Settings changed; reload.");
 const normalized=await normalizeReceipt(value);if(!normalized)throw Error("Invalid image");
 let bytes:Buffer|null=null;
 for(const quality of [82,72,58,44]){
  const candidate=await sharp(normalized).resize(680,850,{fit:"inside",withoutEnlargement:true}).jpeg({quality,mozjpeg:true}).toBuffer();
  if(candidate.length<=MAX_COVER_BYTES){bytes=candidate;break}
 }
 if(!bytes)throw Error("Cover is too large");
 const cover=await storeCatalogImage(bytes);if(!validInstagramCover(cover))throw Error("Invalid stored cover");
 const result=await prisma.$transaction(async tx=>{
  const current=await readInstagramState(tx);if(current.revision!==revision||!current.links.includes(url))throw Error("Settings changed; reload.");
  return persistInstagramState(tx,current,current.links,[...current.covers.filter(c=>c.url!==url),{url,cover}]);
 });
 refresh();return result;
}
export async function removeInstagramShowcaseCover(inputUrl:unknown,expected:unknown){
 await authorize();const revision=revisionSchema.parse(expected),url=verifiedUrl(inputUrl);
 const result=await prisma.$transaction(async tx=>{
  const current=await readInstagramState(tx);if(current.revision!==revision||!current.links.includes(url))throw Error("Settings changed; reload.");
  return persistInstagramState(tx,current,current.links,current.covers.filter(c=>c.url!==url));
 });
 refresh();return result;
}
