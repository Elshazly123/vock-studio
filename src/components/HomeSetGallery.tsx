import Image from "next/image";
import Link from "next/link";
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
  return <ul className="vock-set-catalog" aria-label={ar?"سيتات التصوير":"Studio sets"}>
    {featured.map(set=>{
      const text=localizeSet(set,locale);
      const src=set.images[0];
      const detail=choice?(ar?"اختار السيت":"Select set"):(ar?"التفاصيل والحجز":"Details & booking");
      return <li key={set.id} className="vock-set-catalog-item">
        <Link href={choice?"/book/"+set.slug+choice:"/sets/"+set.slug} className="vock-set-card group" aria-label={text.name+" — "+detail}>
          <div className="vock-set-photo">
            {src?<Image src={src} unoptimized={publicCatalogUrl(src)||src.startsWith("data:")} alt={text.name} fill sizes="(max-width:639px) 47vw, (max-width:1023px) 31vw, 24vw" className="object-cover" />
              :<span className="vock-set-no-image">{ar?"الصورة غير متاحة":"Image unavailable"}</span>}
          </div>
          <div className="vock-set-card-copy">
            <div className="min-w-0">
              <h3>{text.name}</h3>
              {text.tag&&<p>{text.tag}</p>}
            </div>
            <span className="vock-set-arrow" aria-hidden="true">{ar?"←":"→"}</span>
          </div>
        </Link>
      </li>;
    })}
  </ul>;
}
