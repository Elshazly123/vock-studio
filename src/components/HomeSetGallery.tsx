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
 return <div className="vock-set-gallery" data-count={featured.length}>{featured.map((set,i)=>{
  const text=localizeSet(set,locale);
  const src=set.images[0];
  return <Link key={set.id} href={choice?"/book/"+set.slug+choice:"/sets/"+set.slug} className={"vock-gallery-card group"+(i===0?" vock-gallery-lead":"")}>
    {src&&<Image src={src} unoptimized={publicCatalogUrl(src)||src.startsWith("data:")} alt={text.name} fill sizes={i===0?"(max-width:639px) 100vw, 55vw":"(max-width:639px) 50vw, 28vw"} className="object-cover" />}
    <div className="vock-gallery-shade"/>
    <div className="vock-gallery-caption">
      <div><p>{text.tag}</p><h3>{text.name}</h3>{i===0&&<span className="vock-gallery-detail">{choice?(ar?"اختار واحجز":"Select and book"):(ar?"استكشف تفاصيل السيت":"Explore the set")}</span>}</div>
      <span className="vock-gallery-arrow" aria-hidden="true">{ar?"↖":"↗"}</span>
    </div>
  </Link>;
 })}</div>;
}
