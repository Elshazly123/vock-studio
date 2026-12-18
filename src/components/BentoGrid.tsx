import SetCard from "./SetCard";
import ContentRail from "./ContentRail";
import type { SetSummary } from "@/lib/types";
import type { Locale } from "@/lib/i18n";
export default function BentoGrid({ sets, limit, locale, choice }: { choice?:string; sets: SetSummary[]; limit?: number; locale: Locale }) {
  const list = limit ? sets.slice(0, limit) : sets;
  const cards=<ul className={limit?"vock-card-row":"grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4"}>{list.map((s,i)=><li key={s.id} className="min-w-0"><SetCard choice={choice} s={s} index={i} locale={locale}/></li>)}</ul>;
  return limit?<ContentRail ar={locale==="ar"} kind="locations" label={locale==="ar"?"اللوكيشنات":"Locations"}>{cards}</ContentRail>:cards;
}
