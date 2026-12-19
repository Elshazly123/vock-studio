"use server";
import {getCurrentUser} from "./session";
import {prisma} from "./prisma";
import {getSettings} from "./settings";
import {getPublicCatalog} from "./public-catalog";
import {heroLabCatalogPhotos} from "./hero-lab";
import {DEFAULT_HERO_MOTION,HERO_MOTION_ID,heroMotionSchema} from "./hero-motion-settings";
import {readHeroMotion,HERO_MOTION_TAG} from "./hero-motion-store";
import {revalidatePath,revalidateTag} from "next/cache";
async function authorize(){const user=await getCurrentUser();if(!user?.canSettings)throw Error("Unauthorized");return user;}
export async function loadHeroControl(){
 await authorize();
 const [settings,catalog,config]=await Promise.all([getSettings(),getPublicCatalog(),readHeroMotion()]);
 return {config:config??DEFAULT_HERO_MOTION,images:settings.heroImages,video:settings.heroVideoUrl,catalog:heroLabCatalogPhotos(catalog).slice(0,7)};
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
