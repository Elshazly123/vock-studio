import type {MetadataRoute} from "next";
import {prisma} from "@/lib/prisma";
import {publicIndexing,OFFICIAL_ORIGIN} from "@/lib/seo";
import {servicePages,servicePath} from "@/lib/seo-services";
export const dynamic="force-dynamic";
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 if(!publicIndexing())return [];
 const [sets,projects]=await Promise.all([
  prisma.set.findMany({where:{isActive:true},select:{slug:true,updatedAt:true}}),
  prisma.portfolioProject.findMany({where:{publishedAt:{not:null}},select:{slug:true,updatedAt:true}})
 ]);
 return [
 ...["/","/sets","/portfolio","/pricing","/policy"].map(path=>({url:OFFICIAL_ORIGIN+path})),
 ...servicePages.flatMap(s=>(["ar","en"] as const).map(l=>({url:OFFICIAL_ORIGIN+servicePath(s.slug,l)}))),
 ...sets.map(s=>({url:OFFICIAL_ORIGIN+"/sets/"+encodeURIComponent(s.slug),lastModified:s.updatedAt})),
 ...projects.map(s=>({url:OFFICIAL_ORIGIN+"/portfolio/"+encodeURIComponent(s.slug),lastModified:s.updatedAt}))
 ];
}
