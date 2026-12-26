import {getContactSettings} from "@/lib/settings";
import {publicIndexing,OFFICIAL_ORIGIN,jsonLd} from "@/lib/seo";
import {servicePages,servicePath} from "@/lib/seo-services";
export default async function StructuredData(){
 if(!publicIndexing())return null;
 const settings=await getContactSettings();
 const sameAs=[settings.instagramUrl,settings.facebookUrl,settings.tiktokUrl].filter((u):u is string=>typeof u==="string"&&/^https:\/\//i.test(u));
 const raw=settings.whatsappNumber.replace(/[^0-9]/g,"");
 const phone=raw.startsWith("20")?"+"+raw:raw.startsWith("0")?"+20"+raw.slice(1):undefined;
 const data={"@context":"https://schema.org","@graph":[
 {"@type":"LocalBusiness","@id":OFFICIAL_ORIGIN+"/#studio",name:"VOCK Studio",url:OFFICIAL_ORIGIN,description:"استوديو تصوير في مدينة نصر، القاهرة، للبودكاست والريلز والتصوير الفوتوغرافي وتأجير السيتات.",address:{"@type":"PostalAddress",streetAddress:settings.address,addressLocality:"Cairo",addressCountry:"EG"},...(phone?{telephone:phone}:{}),...(sameAs.length?{sameAs}:{}),hasOfferCatalog:{"@type":"OfferCatalog",name:"Studio services",itemListElement:servicePages.map(s=>({"@type":"Offer",itemOffered:{"@type":"Service",name:s.en.name,url:OFFICIAL_ORIGIN+servicePath(s.slug,"en")}}))}},
 {"@type":"WebSite","@id":OFFICIAL_ORIGIN+"/#website",url:OFFICIAL_ORIGIN,name:"VOCK Studio",inLanguage:["ar-EG","en"],publisher:{"@id":OFFICIAL_ORIGIN+"/#studio"}}
 ]};
 return <script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLd(data)}}/>;
}
