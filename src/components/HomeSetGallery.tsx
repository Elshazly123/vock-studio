import SetPhotoPreview from "./SetPhotoPreview";
import ContentRail from "./ContentRail";
import Link from "next/link";
import {localizedPublicPath} from "@/lib/public-language";
import {publicCatalogUrl} from "@/lib/catalog-blob-policy";
import {localizeSet,type SetSummary} from "@/lib/types";
import type {Locale} from "@/lib/i18n";

const order=["classic-library","green-podcast","beige-lounge","black-office","boho-corner","white-studio","vintage-room"];
export default function HomeSetGallery({sets,locale,choice,all=false}:{sets:SetSummary[];locale:Locale;choice?:string;all?:boolean}){
  const ar=locale==="ar";
  const featured=[...sets].sort((a,b)=>{
    const rank=(slug:string)=>{const i=order.indexOf(slug);return i===-1?order.length:i;};
    return rank(a.slug)-rank(b.slug);
  }).slice(0,all?sets.length:7);
  if(!featured.length)return null;
  const cards=<ul data-vock-reveal className={"vock-set-catalog"+(!all?" vock-set-catalog-rail":"")} aria-label={ar?"سيتات التصوير":"Studio sets"}>
    {featured.map(set=>{
      const text=localizeSet(set,locale);
      const src=set.images[0];
      const secondary=set.images.find(image=>image!==src);
      const photo=(image:string|undefined)=>image?{src:image,unoptimized:publicCatalogUrl(image)||/^\/catalog-media\/[a-f0-9]{64}\.jpg$/.test(image)||image.startsWith("data:")}:null;
      const detail=choice?(ar?"شوف المواعيد":"Check available times"):(ar?"التفاصيل والحجز":"Details & booking");
      return <li key={set.id} className="vock-set-catalog-item">
        <Link href={choice?"/book/"+set.slug+choice:localizedPublicPath("/sets/"+set.slug,locale)} className="vock-set-card group" aria-label={text.name+" — "+detail}>
          <SetPhotoPreview primary={photo(src)} secondary={photo(secondary)} alt={text.name} ar={ar}/>
          <div className="vock-set-card-copy">
            <div className="min-w-0">
              <h3>{text.name}</h3>
              {text.tag&&<p>{text.tag}</p>}
            </div>
            <span className="vock-set-card-action">{choice?(ar?"المواعيد":"Times"):(ar?"احجز السيت":"Book set")}</span>
          </div>
        </Link>
        {choice&&<Link href={localizedPublicPath("/sets/"+set.slug+choice,locale)} className="mt-2 flex min-h-11 items-center justify-center rounded border border-neutral-700 px-2 text-center text-sm font-semibold text-neutral-200 hover:border-orange-500 hover:text-orange-300" aria-label={(ar?"صور وتفاصيل ":"Photos and details of ")+text.name}>{ar?"الصور والتفاصيل":"Photos & details"}</Link>}
      </li>;
    })}
  </ul>;
  return all?cards:<ContentRail ar={ar} label={ar?"استكشف سيتات التصوير":"Explore studio sets"} kind="locations">{cards}</ContentRail>;
}
