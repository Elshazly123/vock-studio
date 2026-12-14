import { prisma } from "./prisma";
import type {Prisma} from "@prisma/client";
import {homepageVisibility,pinnedOrder,recentOrder,combineHomepageShowcase,missingHomeCategories,HOMEPAGE_WORK_LIMIT,HOME_CORE_CATEGORIES} from "./portfolio-homepage";
export function publicPortfolioWhere():{publishedAt:{not:null}}{return {publishedAt:{not:null}};}
import { getCurrentUser } from "./session";
import { parsePortfolioVideo } from "./portfolio-media";

export const portfolioCategorySelect = { id: true, slug: true, nameEn: true, nameAr: true, position: true } as const;
export const projectSelect = {
  id: true, slug: true, titleEn: true, titleAr: true, client: true, descriptionEn: true, descriptionAr: true,
  serviceEn: true, serviceAr: true, orientation: true, videoUrl: true, coverVersion: true, featured: true, hiddenFromHome:true,
  publishedAt: true, position: true, categoryId: true, category: { select: portfolioCategorySelect },
  assets:{where:{readyAt:{not:null},deletingAt:null},orderBy:{createdAt:"asc" as const},select:{id:true,kind:true}},
} as const;
export const projectOrder = [{ position: "asc" }, { id: "asc" }] as const;

export function portfolioVideo(value: string) {
  const hosts = (process.env.PORTFOLIO_VIDEO_HOSTS ?? "").split(",").map((host) => host.trim().toLowerCase()).filter(Boolean);
  return parsePortfolioVideo(value, hosts);
}

export async function canManagePortfolio() {
  const user = await getCurrentUser();
  return Boolean(user?.isOwner || user?.canPortfolio);
}

export async function getHomepagePortfolio(tx:Prisma.TransactionClient=prisma) {
  const [pinned, recent, settings, categoryAvailability] = await Promise.all([
    tx.portfolioProject.findMany({
      where: {...homepageVisibility, featured:true}, orderBy:[...pinnedOrder], select:projectSelect,take:HOMEPAGE_WORK_LIMIT,
    }),
    tx.portfolioProject.findMany({
      where: {...homepageVisibility, featured:false}, orderBy:[...recentOrder],select:projectSelect,take:HOMEPAGE_WORK_LIMIT,
    }),
    tx.portfolioSettings.findUnique({ where: { id: "main" }, select: { showreel: { select: projectSelect } } }),
    // Navigation remains accurate even if all six homepage slots are pinned or work is hidden from home.
    tx.portfolioCategory.findMany({where:{slug:{in:[...HOME_CORE_CATEGORIES]},projects:{some:publicPortfolioWhere()}},select:{slug:true}}),
  ]);
  // Only query a missing category when the initial bounded reads did not find it.
  const fallback=await Promise.all(missingHomeCategories(pinned,recent).map(slug=>
    tx.portfolioProject.findFirst({
      where:{...homepageVisibility,featured:false,category:{slug}},
      select:projectSelect,orderBy:[...recentOrder],
    })
  ));
  const reel = settings?.showreel;
  return { availableCategories:categoryAvailability.map(c=>c.slug), featured:combineHomepageShowcase(pinned,recent,fallback.filter((project):project is NonNullable<typeof project>=>project!==null)), showreel: reel?.publishedAt && !reel.hiddenFromHome && projectVideo(reel) ? reel : null };
}

export function coverPath(project: { id: string; coverVersion: number }) {
  return `/portfolio/cover/${project.id}?v=${project.coverVersion}`;
}

export function mediaPath(id:string){return "/portfolio/media/"+id;}
export function projectVideo(project:{assets:{id:string;kind:string}[];videoUrl:string|null}){
 const file=project.assets.find(a=>a.kind==="video");
 return file?{provider:"hosted" as const,url:mediaPath(file.id)}:project.videoUrl?portfolioVideo(project.videoUrl):null;
}
