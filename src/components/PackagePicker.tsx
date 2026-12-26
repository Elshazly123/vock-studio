"use client";

import { useState } from "react";
import Link from "next/link";
import { sessionTiers,sessionDuration } from "@/lib/public-package-catalog";
import { formatEGP, depositFor, localizeCategory, type PricingCategoryData, type PricingTierData, type DepositPolicyData } from "@/lib/types";
import {toWhatsappLink,hasStudioWhatsApp} from "@/lib/types";
import type {ContactPackage} from "@/lib/contact-package-catalog";
import { t, type Locale } from "@/lib/i18n";

export type SelectedPackage = {
  categoryId: string;
  categoryKey: string;
  categoryLabel: string;
  hours: number;
  price: number;
  original: number;
  deposit: number;
  name: string;
};

export default function PackagePicker({
  categories,
  depositPolicy,
  selectedId,
  onSelect,
  locale,
  contactPackages=[],
  whatsappNumber="",
  initialCategoryKey,
  setName,
}: {
  categories: PricingCategoryData[];
  depositPolicy: DepositPolicyData;
  selectedId?: string | null;
  onSelect: (pkg: SelectedPackage) => void;
  locale: Locale;
  contactPackages?:ContactPackage[];
  whatsappNumber?:string;
  initialCategoryKey?:string;
  setName?:string;
}) {
  const s = t(locale);
  const [budget,setBudget]=useState("");
  const [activeCat, setActiveCat] = useState(categories.find(c=>c.tiers.some(t=>selectedId===c.id+"-"+t.hours))?.id??categories.find(c=>c.key===initialCategoryKey)?.id??categories[0]?.id);
  const category = categories.find((c) => c.id === activeCat) ?? categories[0];

  if (!category) return <p className="text-sm text-neutral-400">{locale === "ar" ? "مفيش باقات متاحة دلوقتي." : "No packages available right now."} <Link href="/pricing#custom" className="text-orange-300 underline">{locale==="ar"?"اطلب عرض سعر":"Request a quote"}</Link></p>

  const localizedCurrent = localizeCategory(category, locale);
  const ar=locale==="ar";
  const contact=contactPackages.filter(p=>p.serviceKey===category.key);
  const tiers=sessionTiers(category);
  const validBudget=budget!==""&&Number.isFinite(Number(budget))&&Number(budget)>0;
  const availableTiers=tiers.filter(t=>!validBudget||t.price<=Number(budget));

  return (
    <div>
      <div className="vock-package-tabs mb-5 flex flex-wrap gap-2">
        {categories.map((cat) => {
          const l = localizeCategory(cat, locale);
          return (
            <button
              key={cat.id}
              type="button" aria-pressed={category.id===cat.id}
              onClick={() => setActiveCat(cat.id)}
              className={
                "rounded-sm border px-4 py-2 text-sm font-semibold " +
                (category.id === cat.id
                  ? "border-orange-500 bg-orange-600 text-white"
                  : "border-neutral-800 text-neutral-300 hover:border-neutral-600")
              }
            >
              {l.label}
            </button>
          );
        })}
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {localizedCurrent.includes.map((inc) => (
          <span key={inc} className="rounded-sm border border-neutral-800 px-2.5 py-1 text-[11px] text-neutral-400">
            {inc}
          </span>
        ))}
      </div>

      <label className="mb-5 flex flex-wrap items-center gap-3 text-sm">{locale==="ar"?"ميزانيتك للجلسة بالجنيه":"Session budget in EGP"}<input className="w-36 rounded border border-neutral-700 bg-neutral-900 p-2" type="number" min="1" placeholder={locale==="ar"?"اختياري":"Optional"} value={budget} onChange={e=>setBudget(e.target.value)}/>{budget&&<button type="button" className="text-orange-300" onClick={()=>setBudget("")}>× {locale==="ar"?"الكل":"All"}</button>}</label>
      {budget&&!validBudget&&<p role="status" className="mb-3 text-sm text-neutral-400">{ar?"اكتب ميزانية أكبر من صفر.":"Enter a budget greater than zero."}</p>}
      {validBudget&&tiers.length>0&&!availableTiers.length&&<p role="status" className="mb-3 text-sm text-neutral-300">{ar?"مفيش جلسات في حدود الميزانية دي.":"No sessions within this budget."} <button type="button" className="min-h-11 underline text-orange-300" onClick={()=>setBudget("")}>{ar?"عرض كل الجلسات":"Show all sessions"}</button></p>}
      <div className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
        {tiers.length === 0 && (
          <p className="text-sm text-neutral-500">{locale === "ar" ? "لسه مفيش مدد متاحة لهذه الفئة." : "No durations available for this category yet."}</p>
        )}
        {availableTiers.map((tier: PricingTierData) => {
          const id = category.id + "-" + tier.hours;
          const deposit = depositFor(tier.price,category.key,depositPolicy);
          const isSelected = selectedId === id;
          const discounted=tier.original>tier.price&&tier.original>0;
          return (
            <div
              key={tier.id}
              className={ "vock-pricing-card min-w-0 rounded-sm border p-3 sm:p-5 " + (isSelected ? "border-orange-500 bg-neutral-900" : "border-neutral-800 bg-neutral-900")}
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <h3 className="font-semibold text-neutral-50">
                  {sessionDuration(tier.hours,locale)}
                </h3>
                {discounted&&<span className="rounded-sm bg-orange-600/20 px-1.5 py-0.5 font-mono text-[10px] text-orange-400">
                  {locale === "ar"
                    ? `خصم ${Math.round((1 - tier.price / tier.original) * 100)}%`
                    : `${Math.round((1 - tier.price / tier.original) * 100)}% off`}
                </span>}
              </div>
              {discounted?<p className="mt-3 font-mono text-xs text-neutral-500 line-through">{formatEGP(tier.original, locale)}</p>:<div className="mt-3" aria-hidden="true"/>}
              <p className="vock-price-amount font-black tracking-tight text-orange-500">{formatEGP(tier.price, locale)}</p>
              <p className="mt-2 text-xs text-neutral-300">{`${s.deposit_label} ${formatEGP(deposit, locale)}`}</p>
              <p className="mt-1 text-xs text-neutral-400">{ar?"المتبقي: ":"Balance: "}{formatEGP(Math.max(0,tier.price-deposit),locale)}</p>
              <button
                type="button" aria-pressed={isSelected}
                                data-vock-event="package"
                onClick={() =>
                  onSelect({
                    categoryId: category.id,
                    categoryKey: category.key,
                    categoryLabel: localizedCurrent.label,
                    hours: tier.hours,
                    price: tier.price,
                    original: tier.original,
                    deposit,
                    name: localizedCurrent.label + " · " + sessionDuration(tier.hours,locale),
                  })
                }
                className={
                  "mt-4 w-full min-h-11 rounded-sm py-2 text-sm font-semibold " +
                  (isSelected
                    ? "bg-orange-600 text-white"
                    : "border border-neutral-700 text-neutral-200 hover:border-orange-500 hover:text-orange-500")
                }
              >
                {isSelected ? s.package_selected : s.select_package}
              </button>
            </div>
          );
        })}
      </div>
      {contact.length>0&&<section className="mt-8 border-t border-neutral-800 pt-6 space-y-5" aria-label={ar?"باقات بالتواصل مع الاستوديو":"Packages through the studio"}>
        {(["hours","reels"] as const).map(unit=>{
          const list=contact.filter(p=>p.unit===unit);if(!list.length)return null;
          return <div key={unit}><div className="mb-3 flex flex-wrap items-end justify-between gap-2"><h2 className="text-xl font-bold text-neutral-50">{unit==="reels"?(ar?"باقات تصوير الريلز بالعدد":"Reels per session"):(ar?"باقات الساعات":"Hours packages")}</h2><p className="text-xs text-neutral-400">{ar?"الحجز والدفع بالتواصل مع فريق الاستوديو":"Book and pay through our studio team"}</p></div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{list.map(p=>{
            const amount=unit==="reels"?p.quantity+(ar?" ريلز":" reels"):sessionDuration(p.quantity,locale);
            const message=(ar?"مرحبًا VOCK Studio، عايز أعرف تفاصيل "+localizedCurrent.label+" - "+amount+(p.name?" ("+p.name+")":"")+" بسعر "+p.price+" جنيه.":"Hi VOCK Studio, I'm interested in "+localizedCurrent.label+" - "+amount+(p.name?" ("+p.name+")":"")+" at "+p.price+ " EGP.")+(setName?"\n"+(ar?"السيت: ":"Set: ")+setName:"");
            return <article key={p.id} className="vock-pricing-card min-w-0 rounded-sm border border-neutral-800 bg-neutral-900 p-4 sm:p-5">
              <h3 className="text-lg font-bold text-neutral-50">{amount}</h3>
              {p.name&&p.serviceKey==="location"&&<p className="text-sm text-neutral-400">{p.name}</p>}
              {unit==="reels"&&p.name&&<p className="text-sm text-neutral-400">{p.name}</p>}
              <p className="mt-3 vock-price-amount font-black text-orange-500">{formatEGP(p.price,locale)}</p>
              <p className="mt-2 text-xs text-neutral-400">{unit==="reels"?(ar?"تصوير في جلسة واحدة":"One shooting session")+(p.sessionHours?" · "+sessionDuration(p.sessionHours,locale):""):(p.validityDays?(ar?"الصلاحية: ":"Validity: ")+p.validityDays+(ar?" يوم":" days"):(ar?"الصلاحية حسب الاتفاق":"Validity by agreement"))}</p>
              {hasStudioWhatsApp(whatsappNumber)?<a data-vock-event="package" className="mt-4 flex min-h-11 items-center justify-center rounded-sm border border-orange-500/60 px-2 py-2 text-sm font-semibold text-orange-400 hover:bg-orange-600 hover:text-white" href={toWhatsappLink(whatsappNumber,message)} target="_blank" rel="noopener noreferrer">{ar?"تواصل للحجز والدفع":"Contact to book & pay"}</a>:<p className="mt-4 text-sm text-neutral-400">{ar?"التواصل للحجز غير متاح دلوقتي.":"Booking contact temporarily unavailable."}</p>}
            </article>;
          })}</div></div>;
        })}
      </section>}
      {!contact.length&&!tiers.length&&<Link className="btn-secondary mt-3 inline-flex" href={"/pricing?service="+encodeURIComponent(category.key)+"#custom"}>{ar?"اطلب عرض سعر من الاستوديو":"Request a studio quote"}</Link>}
    </div>
  );
}

