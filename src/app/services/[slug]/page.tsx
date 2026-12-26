import {notFound} from "next/navigation";
import {findService,servicePath} from "@/lib/seo-services";
import {publicMetadata} from "@/lib/seo";
import ServiceLanding from "@/components/ServiceLanding";
type Props={params:Promise<{slug:string}>};
export async function generateMetadata({params}:Props){
 const service=findService((await params).slug);if(!service)return {robots:{index:false,follow:false}};
 const locale="ar" as const,copy=service[locale];
 return publicMetadata(servicePath(service.slug,locale),copy.title,copy.description,locale);
}
export default async function Page({params}:Props){
 const service=findService((await params).slug);if(!service)notFound();
 return <ServiceLanding service={service} locale="ar"/>;
}
