import Brief from "@/components/Brief";
import {getContactSettings} from "@/lib/settings";
import {isHoursPackage,formatEGP,toWhatsappLink} from "@/lib/types";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getDepositPolicy } from "@/lib/deposit-policy";
import { parseCategory } from "@/lib/types";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import PricingBrowser from "@/components/PricingBrowser";
import {publicMetadata} from "@/lib/seo";

export const revalidate = 30;

export async function generateMetadata() {
  const locale = await getLocale();
  return publicMetadata("/pricing",locale==="ar"?"أسعار حجز استوديو التصوير والبودكاست في القاهرة":"Studio rental, podcast & shooting packages in Cairo",locale==="ar"?"قارن باقات وأسعار VOCK Studio الحالية للتصوير وتأجير السيتات، واعرف قيمة العربون قبل الحجز.":"Compare current VOCK Studio packages for shooting and studio rental, and review deposits before booking.",locale);
}

export default async function PricingPage() {
  const raw = await prisma.pricingCategory.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    include: { tiers: { orderBy: { hours: "asc" } } },
  });
  const categories = raw.map(parseCategory);
  const locale = await getLocale();
  const contact=await getContactSettings(),ar=locale==="ar";
  const credits=categories.flatMap(c=>c.tiers.filter(t=>isHoursPackage(c.key,t.hours)));
  const s = t(locale);

  return (
    <section className="mx-auto max-w-5xl px-5 py-14">
      <p className="mb-2 font-mono text-[11px] uppercase tracking-widest text-orange-500">{s.nav_pricing}</p>
      <h1 className="font-black tracking-tight text-3xl text-neutral-50">{s.pricing_page_title}</h1>
      <p className="mt-2 max-w-xl text-sm text-neutral-400">{s.pricing_page_sub}</p>

      <div className="mt-8">
        <div id="prices" className="scroll-mt-24"><PricingBrowser categories={categories.map(c=>({...c,tiers:c.tiers.filter(t=>!isHoursPackage(c.key,t.hours))}))} depositPolicy={await getDepositPolicy()} locale={locale} /></div>
      </div>

      {credits.length>0&&<section className="mt-10"><h2 className="text-2xl font-bold">{ar?"رصيد ساعات لأكتر من جلسة":"Prepaid hours across sessions"}</h2><div className="mt-4 grid gap-3 sm:grid-cols-3">{credits.map(t=><a key={t.id} className="rounded border border-neutral-700 p-5 hover:border-orange-400" href={toWhatsappLink(contact.whatsappNumber,(ar?"محتاج تفاصيل باقة ساعات ":"Prepaid hours: ")+t.hours)}><strong>{t.hours} {ar?"ساعة":"hours"}</strong><p className="my-2 text-xl text-orange-300">{formatEGP(t.price,locale)}</p>{ar?"استفسر على واتساب":"Ask on WhatsApp"} ↗</a>)}</div></section>}
      <Brief ar={ar} number={contact.whatsappNumber}/>
      <div className="mt-10 text-center">
        <Link href="/sets" className="btn-primary inline-flex">
          {s.pricing_cta}
        </Link>
      </div>
    </section>
  );
}
