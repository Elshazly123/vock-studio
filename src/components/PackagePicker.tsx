"use client";

import { useState } from "react";
import { formatEGP, depositFor, isHoursPackage, hoursLabel, localizeCategory, type PricingCategoryData, type PricingTierData, type DepositPolicyData } from "@/lib/types";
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
}: {
  categories: PricingCategoryData[];
  depositPolicy: DepositPolicyData;
  selectedId?: string | null;
  onSelect: (pkg: SelectedPackage) => void;
  locale: Locale;
}) {
  const s = t(locale);
  const [budget,setBudget]=useState("");
  const [activeCat, setActiveCat] = useState(categories.find(c=>c.tiers.some(t=>selectedId===c.id+"-"+t.hours))?.id??categories[0]?.id);
  const category = categories.find((c) => c.id === activeCat) ?? categories[0];

  if (!category) return <p className="text-sm text-neutral-500">{locale === "ar" ? "مفيش باقات متاحة دلوقتي." : "No packages available right now."}</p>;

  const localizedCurrent = localizeCategory(category, locale);

  return (
    <div>
      <div className="vock-package-tabs mb-5 flex flex-wrap gap-2">
        {categories.map((cat) => {
          const l = localizeCategory(cat, locale);
          return (
            <button
              key={cat.id}
              type="button" aria-pressed={activeCat===cat.id}
              onClick={() => setActiveCat(cat.id)}
              className={
                "rounded-sm border px-4 py-2 text-sm font-semibold " +
                (activeCat === cat.id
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
      {budget&&!category.tiers.some(t=>t.price<=Number(budget)&&!isHoursPackage(category.key,t.hours))&&<p>{locale==="ar"?"مفيش جلسات في حدود الميزانية دي.":"No sessions within this budget."}</p>}
      <div className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
        {category.tiers.length === 0 && (
          <p className="text-sm text-neutral-500">{locale === "ar" ? "لسه مفيش مدد متاحة لهذه الفئة." : "No durations available for this category yet."}</p>
        )}
        {category.tiers.filter(t=>!budget||t.price<=Number(budget)&&!isHoursPackage(category.key,t.hours)).map((tier: PricingTierData) => {
          const id = category.id + "-" + tier.hours;
          const deposit = depositFor(tier.price,category.key,depositPolicy);
          const isSelected = selectedId === id;
          const credit=isHoursPackage(category.key,tier.hours);
          const discounted=tier.original>tier.price&&tier.original>0;
          return (
            <div
              key={tier.id}
              className={ "vock-pricing-card min-w-0 rounded-sm border p-3 sm:p-5 " + (isSelected ? "border-orange-500 bg-neutral-900" : "border-neutral-800 bg-neutral-900")}
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <h3 className="font-semibold text-neutral-50">
                  {locale==="ar"&&tier.hours===2?"ساعتين":tier.hours+" "+hoursLabel(tier.hours, locale)}
                </h3>
                {discounted&&<span className="rounded-sm bg-orange-600/20 px-1.5 py-0.5 font-mono text-[10px] text-orange-400">
                  {locale === "ar"
                    ? `خصم ${Math.round((1 - tier.price / tier.original) * 100)}%`
                    : `${Math.round((1 - tier.price / tier.original) * 100)}% off`}
                </span>}
              </div>
              {discounted?<p className="mt-3 font-mono text-xs text-neutral-500 line-through">{formatEGP(tier.original, locale)}</p>:<div className="mt-3" aria-hidden="true"/>}
              <p className="vock-price-amount font-black tracking-tight text-orange-500">{formatEGP(tier.price, locale)}</p>
              <p className="mt-2 text-xs text-neutral-300">{credit ? (locale==="ar"?"رصيد مدفوع مقدمًا — يستخدم على جلسات منفصلة":"Prepaid hours — use across sessions") : `${s.deposit_label} ${formatEGP(deposit, locale)}`}</p>
              <button
                type="button" aria-pressed={isSelected}
                disabled={tier.hours > 24 || credit}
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
                    name: localizedCurrent.label + " · " + tier.hours + " " + hoursLabel(tier.hours, locale),
                  })
                }
                className={
                  "mt-4 w-full min-h-11 rounded-sm py-2 text-sm font-semibold " +
                  (isSelected
                    ? "bg-orange-600 text-white"
                    : "border border-neutral-700 text-neutral-200 hover:border-orange-500 hover:text-orange-500")
                }
              >
                {tier.hours > 24 || credit ? (locale === "ar" ? "باقة ساعات — تواصل مع الإدارة" : "Hours package — contact studio") : isSelected ? s.package_selected : s.select_package}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
