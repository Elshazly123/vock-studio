"use server";
import {getCurrentUser} from "./session";
import {prisma} from "./prisma";
import {getSettings} from "./settings";
import {createHash} from "node:crypto";
import {z} from "zod";
import {normalizeReceipt} from "./receipt";
import {storeCatalogImage} from "./local-catalog";
import {PUBLIC_HOME_MEDIA_TAG,PUBLIC_CONTACT_TAG} from "./public-cache-policy";
import {siteOrigin} from "./deployment";
import {getPublicCatalog} from "./public-catalog";
import {heroLabCatalogPhotos} from "./hero-lab";
import {DEFAULT_HERO_MOTION,HERO_MOTION_ID,heroMotionSchema} from "./hero-motion-settings";
import {readHeroMotion,HERO_MOTION_TAG} from "./hero-motion-store";
import {revalidatePath,revalidateTag} from "next/cache";
async function authorize(){const user=await getCurrentUser();if(!user?.canSettings)throw Error("Unauthorized");return user;}
export async function loadHeroControl(){
 await authorize();
 const [settings,catalog,config]=await Promise.all([getSettings(),getPublicCatalog(),readHeroMotion()]);
 const raw=await readPhotoRow();
 return {config:config??DEFAULT_HERO_MOTION,images:raw.images,photoRevision:raw.revision,video:settings.heroVideoUrl,catalog:heroLabCatalogPhotos(catalog).slice(0,7),homepage:siteOrigin()??"/"};
}
export async function saveHeroControl(input:unknown){
 await authorize();
 const config=heroMotionSchema.parse(input);
 const data=JSON.stringify(config);
 await prisma.siteSettings.upsert({where:{id:HERO_MOTION_ID},update:{heroImages:data},create:{id:HERO_MOTION_ID,heroImages:data},select:{id:true}});
 revalidateTag(HERO_MOTION_TAG);
 revalidatePath("/");
 return config;
}

function revision(raw:string){return createHash("sha256").update(raw).digest("hex");}
async function readPhotoRow(){
 const row=await prisma.siteSettings.findUnique({where:{id:"main"},select:{heroImages:true}});
 const raw=row?.heroImages??"[]";
 const images=z.array(z.string()).max(20).parse(JSON.parse(raw));
 return {raw,images,revision:revision(raw),exists:!!row};
}
async function writePhotoRow(current:Awaited<ReturnType<typeof readPhotoRow>>,images:string[]){
 const raw=JSON.stringify(images);
 if(current.exists){
  const result=await prisma.siteSettings.updateMany({where:{id:"main",heroImages:current.raw},data:{heroImages:raw}});
  if(result.count!==1)throw Error("Photos changed; reload before saving.");
 }else{
  await prisma.siteSettings.create({data:{id:"main",heroImages:raw},select:{id:true}});
 }
 revalidateTag(PUBLIC_HOME_MEDIA_TAG);revalidateTag(PUBLIC_CONTACT_TAG);revalidatePath("/");
 return {images,photoRevision:revision(raw)};
}
export async function saveHeroPhotoOrder(order:unknown,expected:unknown){
 await authorize();
 const token=z.string().regex(/^[a-f0-9]{64}$/).parse(expected);
 const indices=z.array(z.number().int().min(0).max(19)).max(20).parse(order);
 const current=await readPhotoRow();
 if(token!==current.revision||new Set(indices).size!==indices.length||indices.some(i=>i>=current.images.length))throw Error("Photos changed; reload before saving.");
 return writePhotoRow(current,indices.map(i=>current.images[i]));
}
export async function uploadHeroPhoto(value:unknown,expected:unknown){
 await authorize();
 const token=z.string().regex(/^[a-f0-9]{64}$/).parse(expected);
 const current=await readPhotoRow();
 if(token!==current.revision||current.images.length>=20)throw Error("Photos changed or limit reached.");
 const normalized=await normalizeReceipt(value);if(!normalized)throw Error("Invalid image");
 const src=await storeCatalogImage(normalized);
 return writePhotoRow(current,[...current.images,src]);
}
