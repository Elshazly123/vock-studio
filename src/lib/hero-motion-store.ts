import {prisma} from "./prisma";
import {boundedPublicCache} from "./public-cache";
import {decodeHeroMotion,HERO_MOTION_ID} from "./hero-motion-settings";
// Dedicated, versioned settings row: heroImages contains only small JSON configuration here.
// The existing id=main row continues to contain the actual images and video. No schema change.
export const HERO_MOTION_TAG="vock:hero-motion:v1";
export const readHeroMotion=async()=>{
 const row=await prisma.siteSettings.findUnique({where:{id:HERO_MOTION_ID},select:{heroImages:true}});
 return decodeHeroMotion(row?.heroImages);
};
export const getHeroMotion=boundedPublicCache(readHeroMotion,HERO_MOTION_TAG);
