"use client";

import { useEffect, useState, useRef } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { useRouter } from "next/navigation";
import {bookingAnalyticsVisitId} from "@/lib/conversion-client";
import PackagePicker, { type SelectedPackage } from "./PackagePicker";
import { createBooking, getAvailableSlots, joinWaitlist, validateBookingCoupon, type SlotStatus } from "@/lib/booking-actions";
import {nextDay} from "@/lib/agenda-metrics";
import {clock} from "@/lib/package-choice";
import {sessionDuration} from "@/lib/public-package-catalog";
import { localizeCategory, cancellationPolicy, hoursLabel, formatEGP, depositFor, isHoursPackage, type PricingCategoryData, type DepositPolicyData } from "@/lib/types";
import { t, type Locale } from "@/lib/i18n";

type Step = 1 | 2 | 3;

function todayISO() {
  return formatInTimeZone(new Date(), "Africa/Cairo", "yyyy-MM-dd");
}

export default function BookingWizard({
  setId,
  setName,
  categories,
  depositPolicy,
  cancellationHours,
  preselected,
  locale,
}: {
  setId: string;
  setName: string;
  categories: PricingCategoryData[];
  depositPolicy: DepositPolicyData;
  cancellationHours:number;
  preselected?: { categoryId: string; hours: number };
  locale: Locale;
}) {
  const router = useRouter();
  const s = t(locale);

  const initialPackage = (() => {
    if (!preselected) return null;
    const cat = categories.find((c) => c.id === preselected.categoryId);
    const tier = cat?.tiers.find((ti) => ti.hours === preselected.hours);
    if (!cat || !tier || tier.hours > 24 || isHoursPackage(cat.key,tier.hours)) return null;
    return {
      categoryId: cat.id,
      categoryKey: cat.key,
      categoryLabel: localizeCategory(cat,locale).label,
      hours: tier.hours,
      price: tier.price,
      original: tier.original,
      deposit: depositFor(tier.price,cat.key,depositPolicy),
      name: localizeCategory(cat,locale).label + " · " + sessionDuration(tier.hours,locale),
    };
  })();

  const [step, setStep] = useState<Step>(initialPackage ? 2 : 1);
  const [pkg, setPkg] = useState<SelectedPackage | null>(initialPackage);
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState<string | null>(null);
  const [availableSlots, setAvailableSlots] = useState<SlotStatus[]>([]);
  const alternative=useRef<string|null>(null);
  const [suggestions,suggest]=useState<{date:string;time:string}[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [slotRevision,refreshSlots]=useState(0);
  const [agreed, setAgreed] = useState(false);
  const [whatsappConsent,setWhatsAppConsent]=useState(false);

  const [form, setForm] = useState({
    customerName: "",
    customerPhone: "",
    customerEmail: "",
    notes: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inFlight=useRef(false);
  const lastRequest=useRef<{signature:string;key:string}|null>(null);

  const [couponInput, setCouponInput] = useState("");
  const [couponApplied, setCouponApplied] = useState<{ code: string; discount: number; finalPrice: number; depositAmount: number } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponChecking, setCouponChecking] = useState(false);

  const [waitlistName, setWaitlistName] = useState("");
  const [waitlistPhone, setWaitlistPhone] = useState("");
  const [waitlistSent, setWaitlistSent] = useState(false);
  const [waitlistError, setWaitlistError] = useState<string | null>(null);

  useEffect(() => {
    if (step !== 2) return;
    let cancelled = false;
    setLoadingSlots(true);
    setTime(null);suggest([]);setError(null);
    setWaitlistSent(false);
    setWaitlistError(null);
    getAvailableSlots(setId, date, pkg?.hours)
      .then(async slots=>{
        if(cancelled)return;
        setAvailableSlots(slots);
        if(alternative.current&&slots.some(s=>s.available&&s.time===alternative.current))setTime(alternative.current);
        alternative.current=null;
        if(!slots.length||slots.some(s=>s.available))return;
        for(let i=1;i<=3&&!cancelled;i++){
          const next=nextDay(date,i);
          const free=(await getAvailableSlots(setId,next,pkg?.hours)).filter(s=>s.available).slice(0,3);
          if(free.length){if(!cancelled)suggest(free.map(s=>({time:s.time,date:next})));break}
        }
      })
      .catch(() => {if(!cancelled){setAvailableSlots([]);setError(locale==="ar"?"تعذر تحميل المواعيد. حاول مرة أخرى.":"Unable to load availability. Try again.");}})
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });
    return () => {
      cancelled = true;
    };
  }, [date, step, setId, pkg?.hours,slotRevision,locale]);

  async function handleApplyCoupon() {
    if (!couponInput.trim() || !pkg) return;
    setCouponChecking(true);
    setCouponError(null);
    try {
    const res = await validateBookingCoupon(couponInput.trim(), pkg.categoryId,pkg.hours);
    if ("error" in res) {
      setCouponError(res.error);
      setCouponApplied(null);
    } else {
      setCouponApplied({ code: couponInput.trim().toUpperCase(), discount: res.discount, finalPrice: res.finalPrice, depositAmount: res.depositAmount });
    }
    } catch {
      setCouponApplied(null);
      setCouponError(locale==="ar"?"تعذر مراجعة الكوبون. حاول مرة أخرى.":"Unable to verify coupon. Try again.");
    } finally {setCouponChecking(false);}
  }

  async function handleJoinWaitlist() {
    if (!waitlistName || !/^01[0125][0-9]{8}$/.test(waitlistPhone)) return;
    setWaitlistError(null);
    try {
      const result = await joinWaitlist({ setId, date, customerName: waitlistName, customerPhone: waitlistPhone });
      if (result.error) setWaitlistError(result.error);
      else setWaitlistSent(true);
    } catch {
      setWaitlistError(locale === "ar" ? "تعذّر التسجيل، جرّب تاني" : "Could not join the waitlist. Try again.");
    }
  }

  async function handleSubmit() {
    if (!pkg || !time || !agreed || inFlight.current) return;
    inFlight.current=true;
    setSubmitting(true);
    setError(null);

    try {
    const input = {
      setId,
      categoryId: pkg.categoryId,
      tierHours: pkg.hours,
      date,
      startTime: time,
      couponCode: couponApplied ? couponApplied.code : undefined,
      expectedPrice: couponApplied?.finalPrice ?? pkg.price,
      expectedDeposit: couponApplied?.depositAmount ?? pkg.deposit,
      expectedCancellationHours:cancellationHours,
      whatsappConsent,
      ...form,
    };
    const signature=JSON.stringify(input);
    if(lastRequest.current?.signature!==signature)lastRequest.current={signature,key:crypto.randomUUID()};
    const res=await createBooking({...input,requestKey:lastRequest.current.key},await bookingAnalyticsVisitId());

    if ("error" in res) {
      setError(res.error);
      setSubmitting(false);
      return;
    }

    router.push(`/book/confirm/${res.bookingId}`);
    } catch {
      setError(locale==="ar"?"تعذر إتمام الحجز. راجع المواعيد قبل إعادة المحاولة.":"Unable to complete booking. Check availability before trying again.");
    } finally {inFlight.current=false;setSubmitting(false);}
  }

  return (
    <div>
      <ol className="mb-8 flex items-center gap-3">
        {([1, 2, 3] as Step[]).map((step_, i) => (
          <div key={step_} className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span
                className={
                  "flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs " +
                  (step === step_
                    ? "bg-orange-600 text-white"
                    : step > step_
                    ? "border border-orange-500 text-orange-500"
                    : "border border-neutral-700 text-neutral-500")
                }
              >
                {step_}
              </span>
              <span className={"text-xs " + (step === step_ ? "text-neutral-100" : "text-neutral-500")}>
                {step_ === 1 ? s.step_package : step_ === 2 ? s.step_time : s.step_details}
              </span>
            </div>
            {i < 2 && <span className="h-px w-6 bg-neutral-800" />}
          </div>
        ))}
      </ol>

      {step === 1 && (
        <div>
          <PackagePicker
            categories={categories}
             depositPolicy={depositPolicy}
            selectedId={pkg ? pkg.categoryId + "-" + pkg.hours : null}
            onSelect={setPkg}
            locale={locale}
          />
          <button
            disabled={!pkg}
            onClick={() => {setLoadingSlots(true);setStep(2);}}
            className="btn-primary mt-6 w-full disabled:cursor-not-allowed disabled:opacity-30"
          >
            {s.next_pick_time}
          </button>
        </div>
      )}

      {step === 2 && pkg && (
        <div>
          <div className="card-frame mb-6 flex items-center justify-between p-4">
            <span className="text-sm text-neutral-100">{pkg.name}</span>
            <button onClick={() => { setStep(1); setCouponApplied(null); setCouponInput(""); setCouponError(null); }} className="font-mono text-xs text-orange-500 hover:underline">
              {s.change_package}
            </button>
          </div>

          <label className="mb-2 block text-sm text-neutral-400">{s.pick_day}</label>
          <input
            type="date"
            min={todayISO()}
            value={date}
            onChange={e=>{if(!e.target.value)return;alternative.current=null;setLoadingSlots(true);setTime(null);setDate(e.target.value)}}
            className="w-full rounded-sm border border-neutral-800 bg-neutral-900 px-4 py-3 font-mono text-sm text-neutral-100"
          />

          <div className="mb-2 mt-5 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-neutral-400">{s.available_times}</p><button type="button" className="btn-secondary" disabled={loadingSlots} onClick={()=>{alternative.current=time;setLoadingSlots(true);refreshSlots(n=>n+1)}}>{locale==="ar"?"تحديث المواعيد":"Refresh availability"}</button></div>
          <p className="mb-3 text-xs text-neutral-400">{locale === "ar" ? "لخصوصيتك، الاستوديو بيستقبل حجز واحد فقط في نفس الفترة، حتى لو اللوكيشن مختلف." : "For your privacy, the entire studio accepts only one booking at a time, regardless of the selected set."}</p>
          <p className="my-3 text-sm text-orange-200">{s.package_label} · {formatEGP(pkg.price,locale)} · {s.deposit_label} {formatEGP(pkg.deposit,locale)}</p>
          {!loadingSlots&&suggestions.length>0&&<div className="my-4"><p>{locale==="ar"?"أقرب بدائل متاحة":"Next available options"}</p>{suggestions.map(s=><button className="btn-secondary m-1" key={s.time} onClick={()=>{alternative.current=s.time;setLoadingSlots(true);setDate(s.date)}}>{s.date} · {clock(s.time,locale==="ar")}</button>)}</div>}
          {loadingSlots ? (
            <p className="text-sm text-neutral-500">{s.loading_times}</p>
          ) : !availableSlots.length ? <p role="alert">{locale==="ar"?"تعذر عرض المواعيد، جرّب يوم تاني أو حدّث الصفحة.":"No schedule available. Change the date or refresh."}</p> : availableSlots.every((slot) => !slot.available) ? (
            <div>
              <p className="text-sm text-red-400">{s.no_times}</p>
              {waitlistSent ? (
                <p className="mt-3 text-sm text-orange-400">{s.waitlist_done}</p>
              ) : (
                <div className="mt-3 rounded-sm border border-dashed border-neutral-700 p-4">
                  <p className="mb-3 text-sm text-neutral-300">{s.waitlist_intro}</p>
                  <input
                    placeholder={s.waitlist_name}
                    value={waitlistName}
                    onChange={(e) => setWaitlistName(e.target.value)}
                    className="mb-2 w-full rounded-sm border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
                  />
                  <input
                    placeholder={s.waitlist_phone}
                    dir="ltr"
                    value={waitlistPhone}
                    onChange={(e) => setWaitlistPhone(e.target.value)}
                    className="mb-3 w-full rounded-sm border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
                  />
                  <button onClick={handleJoinWaitlist} className="btn-secondary w-full">
                    {s.waitlist_submit}
                  </button>
                  {waitlistError && <p className="mt-2 text-sm text-red-400">{waitlistError}</p>}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
              {availableSlots.map((slot) => (
                <button
                  key={slot.time}
                  onClick={() => slot.available && setTime(slot.time)}
                  disabled={!slot.available}
                  className={
                    "rounded-sm border px-2 py-2 font-mono text-xs " +
                    (!slot.available
                      ? "cursor-not-allowed border-neutral-900 bg-neutral-900 text-neutral-700 line-through"
                      : time === slot.time
                      ? "border-orange-500 bg-orange-600 text-white"
                      : "border-neutral-800 text-neutral-100 hover:border-neutral-600")
                  }
                >
                  {clock(slot.time,locale==="ar")}{slot.reason&&<small className="block text-[10px]">{locale==="ar"?({past:"فات",closed:"مغلق",booked:"محجوز",turnover:"تجهيز"} as Record<string,string>)[slot.reason]:slot.reason}</small>}
                </button>
              ))}
            </div>
          )}
          {time&&<p role="status" className="my-3 text-sm">{locale==="ar"?"من ":"From "}{clock(time,locale==="ar")}{locale==="ar"?" لحد ":" to "}{clock(time,locale==="ar",pkg.hours)}</p>}
          {!loadingSlots && availableSlots.some((slot) => !slot.available) && (
            <p className="mt-2 font-mono text-[10px] text-neutral-600">{s.booked_times_note}</p>
          )}

          <button
            disabled={!time||loadingSlots||!availableSlots.some(slot=>slot.time===time&&slot.available)}
            onClick={() => setStep(3)}
            className="btn-primary mt-6 w-full disabled:cursor-not-allowed disabled:opacity-30"
          >
            {s.next_your_details}
          </button>
        </div>
      )}

      {step===3&&pkg&&<button className="mb-5 text-orange-300 underline" onClick={()=>{alternative.current=time;setLoadingSlots(true);setStep(2)}}>{locale==="ar"?"تغيير الميعاد":"Change date or time"}</button>}
      {step === 3 && pkg && (
        <div>
          <div className="card-frame mb-5 space-y-1 p-4 text-sm text-neutral-300">
            <p><span className="text-neutral-500">{s.package_label}: </span>{pkg.name}</p>
            <p><span className="text-neutral-500">{s.time_label}: </span>{date} — {time&&clock(time,locale==="ar")} → {time&&clock(time,locale==="ar",pkg.hours)}</p>
            {couponApplied ? (
              <>
                <p><span className="text-neutral-500">{locale === "ar" ? "السعر بعد الخصم" : "Discounted price"}: </span><span className="text-orange-500">{formatEGP(couponApplied.finalPrice, locale)}</span></p>
                <p><span className="text-neutral-500">{s.deposit_label}: </span><span className="text-orange-500">{formatEGP(couponApplied.depositAmount, locale)}</span></p>
              </>
            ) : (
              <p><span className="text-neutral-500">{s.deposit_label}: </span><span className="text-orange-500">{formatEGP(pkg.deposit, locale)}</span></p>
            )}
          </div>

          <div className="mb-5 flex gap-2">
            <input
              placeholder={s.coupon_placeholder}
              dir="ltr"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              disabled={!!couponApplied}
              className="flex-1 rounded-sm border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 disabled:opacity-50"
            />
            <button
              onClick={handleApplyCoupon}
              disabled={couponChecking || !!couponApplied || !couponInput.trim()}
              className="rounded-sm border border-orange-500 px-4 py-2 text-xs font-semibold text-orange-400 hover:bg-orange-600 hover:text-white disabled:opacity-40"
            >
              {couponChecking ? "..." : couponApplied ? s.coupon_applied : s.coupon_apply}
            </button>
          </div>
          {couponError && <p className="-mt-3 mb-4 text-xs text-red-400">{couponError}</p>}

          <div className="space-y-3">
            <input
              placeholder={s.full_name}
              value={form.customerName}
              onChange={(e) => setForm({ ...form, customerName: e.target.value })}
              className="w-full rounded-sm border border-neutral-800 bg-neutral-900 px-4 py-3 text-sm text-neutral-100 placeholder:text-neutral-600"
            />
            <input
              placeholder={s.phone}
              dir="ltr"
              value={form.customerPhone}
              onChange={(e) => {setForm({ ...form, customerPhone: e.target.value });setWhatsAppConsent(false)}}
              className="w-full rounded-sm border border-neutral-800 bg-neutral-900 px-4 py-3 text-sm text-neutral-100 placeholder:text-neutral-600"
            />
            <input
              placeholder={s.email}
              dir="ltr"
              value={form.customerEmail}
              onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
              className="w-full rounded-sm border border-neutral-800 bg-neutral-900 px-4 py-3 text-sm text-neutral-100 placeholder:text-neutral-600"
            />
            <textarea
              placeholder={s.notes_optional}
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full rounded-sm border border-neutral-800 bg-neutral-900 px-4 py-3 text-sm text-neutral-100 placeholder:text-neutral-600"
            />
          </div>

          <label className="mt-4 flex items-start gap-2 text-xs text-neutral-400">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5" />
            <span>{cancellationPolicy(locale,cancellationHours)}</span>
          </label>

          <label className="mt-4 flex items-start gap-2 text-xs text-neutral-400"><input type="checkbox" checked={whatsappConsent} onChange={e=>setWhatsAppConsent(e.target.checked)} className="mt-0.5"/><span>{locale==="ar"?"أوافق على استقبال رسالة تأكيد الحجز وتفاصيل المبلغ فقط على واتساب.":"I agree to receive the booking confirmation and payment summary via WhatsApp only."}</span></label>
          {pkg&&<div className="my-4 rounded border border-orange-900 p-4 text-sm leading-7"><p>{locale==="ar"?"المتبقي بعد العربون":"Balance after deposit"} · {formatEGP((couponApplied?.finalPrice??pkg.price)-(couponApplied?.depositAmount??pkg.deposit),locale)}</p>{s.step3_b}</div>}
          {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

          <button
            disabled={submitting || !agreed || !form.customerName || !form.customerPhone || !form.customerEmail}
            onClick={handleSubmit}
            className="btn-primary mt-4 w-full disabled:cursor-not-allowed disabled:opacity-30"
          >
            {submitting ? s.submitting : s.submit_booking}
          </button>
        </div>
      )}
    </div>
  );
}
