import {packageQuery} from "@/lib/package-choice";
import Link from "next/link";
import { getPublicCatalog } from "@/lib/public-catalog";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import BentoGrid from "@/components/BentoGrid";
import {publicMetadata} from "@/lib/seo";

export const revalidate = 30;

export async function generateMetadata() {
  const locale = await getLocale();
  return publicMetadata("/sets",locale==="ar"?"سيتات ولوكيشنات تصوير للإيجار في القاهرة":"Photography studio sets for rent in Cairo",locale==="ar"?"شاهد صور سيتات VOCK Studio بمدينة نصر واختر لوكيشن التصوير والباقات والمواعيد المتاحة.":"Browse VOCK Studio sets in Nasr City, choose a shooting location and check packages and availability.",locale);
}

export default async function SetsPage({searchParams}:{searchParams:Promise<{categoryId?:string|string[],hours?:string|string[]}>}) {
  const q=await searchParams;
  const choice=packageQuery(q.categoryId,q.hours);
  const sets = await getPublicCatalog();
  const locale = await getLocale();
  const s = t(locale);

  return (
    <section className="mx-auto max-w-5xl px-5 py-14">
      <p className="mb-2 font-mono text-[11px] uppercase tracking-widest text-orange-500">{s.nav_sets}</p>
      <h1 className="font-black tracking-tight text-3xl text-neutral-50">{sets.length} {s.sets_title_suffix}</h1>
      <p className="mt-2 max-w-xl text-sm text-neutral-400">{s.sets_sub}</p>
      <div className="mt-8">
        {choice&&<p className="mb-5 text-sm text-orange-200">{locale==="ar"?"اختار السيت عشان تكمل بالباقة اللي اخترتها.":"Choose a set to continue with your package."} <Link href="/pricing" className="underline">{locale==="ar"?"تغيير الباقة":"Change package"}</Link></p>}
        <BentoGrid choice={choice} sets={sets} locale={locale} />
      </div>
    </section>
  );
}
