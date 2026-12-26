import type {MetadataRoute} from "next";
import {prisma} from "@/lib/prisma";
import {publicIndexing,canonicalPublicUrl,languageAlternates} from "@/lib/seo";
import {servicePages} from "@/lib/seo-services";
export const dynamic="force-dynamic";
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 if(!publicIndexing())return [];
 const [sets,projects]=await Promise.all([
  prisma.set.findMany({where:{isActive:true},select:{slug:true,updatedAt:true}}),
  prisma.portfolioProject.findMany({where:{publishedAt:{not:null}},select:{slug:true,updatedAt:true}})
 ]);
 const paths=[...["/","/sets","/portfolio","/pricing","/policy",...servicePages.map(s=>"/services/"+s.slug)].map(path=>({path,lastModified:undefined as Date|undefined})),
 ...sets.map(s=>({path:"/sets/"+encodeURIComponent(s.slug),lastModified:s.updatedAt})),
 ...projects.map(s=>({path:"/portfolio/"+encodeURIComponent(s.slug),lastModified:s.updatedAt}))];
 return paths.flatMap(({path,lastModified})=>(["en","ar"] as const).map(locale=>({url:canonicalPublicUrl(path,locale),...(lastModified?{lastModified}:{}),alternates:{languages:languageAlternates(path)}})));
}
