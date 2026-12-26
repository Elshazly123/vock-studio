import Link from "next/link";
import {localizedPublicPath} from "@/lib/public-language";
import type {Locale} from "@/lib/i18n";
import type {HomePricingCategory} from "@/lib/home-pricing";
import {formatEGP,hoursLabel} from "@/lib/types";

export default function HomePackagePreview({categories,locale}:{categories:HomePricingCategory[];locale:Locale}){
  if(!categories.length)return null;
  const ar=locale==="ar";
  return <section className="vock-home-shell vock-home-prices" aria-labelledby="home-price-title" data-vock-reveal>
    <div className="vock-section-heading"><div><h2 id="home-price-title">{ar?"الباقات والأسعار":"Find your package"}</h2><p>{ar?"اختار الباقة المناسبة لجلسة التصوير.":"Compare studio rental and production packages."}</p></div><Link href={localizedPublicPath("/pricing",locale)} className="vock-inline-link">{ar?"كل الأسعار":"All pricing"}</Link></div>
    <div className="vock-price-overview">
      {categories.map(c=><Link key={c.id} href={localizedPublicPath("/pricing#prices",locale)} className="vock-price-preview">
        <h3>{ar?c.label:c.labelEn||c.label}</h3>
        <div className="vock-price-amount"><span>{ar?"من":"From"}</span><strong>{formatEGP(c.price,locale)}</strong></div>
        <p>{ar?"باقة":"Package"} · {ar&&c.hours===2?"ساعتين":c.hours+" "+hoursLabel(c.hours,locale)}</p>
      </Link>)}
    </div>
    <p className="vock-price-note">{ar?"راجع تفاصيل الباقة والأسعار الحالية والعربون قبل الحجز.":"See current pricing, inclusions and deposit before booking."}</p>
  </section>;
}
