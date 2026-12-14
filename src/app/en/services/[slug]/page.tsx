import {notFound} from "next/navigation";
import {findService,servicePath} from "@/lib/seo-services";
import {publicMetadata,OFFICIAL_ORIGIN} from "@/lib/seo";
import ServiceLanding from "@/components/ServiceLanding";
type Props={params:Promise<{slug:string}>};
export async function generateMetadata({params}:Props){
 const service=findService((await params).slug);if(!service)return {robots:{index:false,follow:false}};
 const locale="en" as const,copy=service[locale];
 return publicMetadata(servicePath(service.slug,locale),copy.title,copy.description,locale,{languages:{"ar-EG":OFFICIAL_ORIGIN+servicePath(service.slug,"ar"),"en":OFFICIAL_ORIGIN+servicePath(service.slug,"en"),"x-default":OFFICIAL_ORIGIN+servicePath(service.slug,"ar")}});
}
export default async function Page({params}:Props){
 const service=findService((await params).slug);if(!service)notFound();
 return <ServiceLanding service={service} locale="en"/>;
}
