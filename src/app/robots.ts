import type {MetadataRoute} from "next";
import {publicIndexing,OFFICIAL_ORIGIN} from "@/lib/seo";
export default function robots():MetadataRoute.Robots{
 if(!publicIndexing())return {rules:{userAgent:"*",disallow:"/"}};
 return {rules:{userAgent:"*",allow:"/",disallow:["/admin/","/admin","/api/","/book/","/quote/","/portfolio/upload/","/hours"]},sitemap:OFFICIAL_ORIGIN+"/sitemap.xml"};
}

