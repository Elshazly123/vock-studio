import type {MetadataRoute} from "next";
import {publicIndexing,OFFICIAL_ORIGIN} from "@/lib/seo";
export default function robots():MetadataRoute.Robots{
 if(!publicIndexing())return {rules:{userAgent:"*",disallow:"/"}};
 return {rules:{userAgent:"*",allow:"/",disallow:["/api/","/portfolio/upload/"]},sitemap:OFFICIAL_ORIGIN+"/sitemap.xml"};
}
