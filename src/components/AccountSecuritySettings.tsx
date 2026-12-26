"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Locale } from "@/lib/i18n";
import {
  changeAccountPassword, generateBackupCodes, removeRecoveryEmail, requestRecoveryEmail, resetStaffPassword, revokeAllAdminSessions,
} from "@/lib/account-actions";
import { AccountField, AccountMessage, PasswordField, accountInput, adminText } from "./AdminAccountUI";

type Section = "password" | "email" | "codes" | "staff" | "sessions";

export default function AccountSecuritySettings({ locale, forced, verifiedEmail, unusedCodes, staff }: {
  locale: Locale; forced: boolean; verifiedEmail?: string | null; unusedCodes?: number; staff: { id: string; name: string; username: string }[];
}) {
  const s = adminText[locale];
  const router = useRouter();
  const staffId = useId();
  const [busy, setBusy] = useState<Section | null>(null);
  const [notice, setNotice] = useState<{ section: Section; text: string; error?: boolean }>();
  const [codes, setCodes] = useState<string[]>([]);
  const [temporary, setTemporary] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>, section: Section) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const read = (key: string) => String(data.get(key) ?? "");
    const current = read("current");
    if (section === "codes" && (unusedCodes ?? 0) > 0 &&
        !window.confirm(locale === "ar"
          ? "هيتم إلغاء كل الرموز الاحتياطية القديمة غير المستخدمة. هل تريد المتابعة؟"
          : "All unused backup codes will be invalidated. Continue?")) return;
    if (section === "sessions" && !window.confirm(locale === "ar"
      ? "سيتم تسجيل خروج حسابك من جميع الأجهزة بما فيها الجهاز الحالي. هل تريد المتابعة؟"
      : "Sign this account out on all devices, including this one?")) return;
    if (section === "codes") setCodes([]);
    setBusy(section);
    setNotice(undefined);
    if (section === "staff") setTemporary("");
    try {
      if (section === "password") {
        if (read("new") !== read("confirm")) {
          setNotice({ section, text: s.mismatch, error: true });
          return;
        }
        const result = await changeAccountPassword(current, read("new"));
        if ("error" in result) throw new Error();
        form.reset();
        router.replace("/admin/login");
        router.refresh();
      } else if (section === "sessions") {
        const result = await revokeAllAdminSessions(current);
        if ("error" in result) throw new Error();
        form.reset();
        router.replace("/admin/login");
        router.refresh();
      } else if (section === "email") {
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        const remove = submitter?.getAttribute("value") === "remove";
        const result = remove ? await removeRecoveryEmail(current) : await requestRecoveryEmail(read("email"), current);
        if ("error" in result) {
          setNotice({ section, text: result.error === "emailUnavailable" ? s.unavailable : result.error === "limited" ? s.limited : s.invalid, error: true });
          return;
        }
        setNotice({ section, text: remove ? s.removed : s.verifySent });
        form.reset();
        router.refresh();
      } else if (section === "codes") {
        const result = await generateBackupCodes(current);
        if (!("codes" in result) || !result.codes) throw new Error();
        setCodes(result.codes);
        setNotice({ section, text: s.saveCodes });
        form.reset();
        router.refresh();
      } else {
        const result = await resetStaffPassword(read("staff"), current);
        if (!("temporaryPassword" in result) || !result.temporaryPassword) throw new Error();
        setTemporary(result.temporaryPassword);
        setNotice({ section, text: s.temporary });
        form.reset();
      }
    } catch {
      setNotice({ section, text: s.invalid, error: true });
    } finally {
      setBusy(null);
    }
  }

  function sectionForm(section: Section, title: string, children: ReactNode) {
    return <form className="space-y-4 rounded-sm border border-neutral-800 bg-neutral-900/55 p-5 sm:p-6"
      onSubmit={(event) => submit(event, section)}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
      {notice?.section === section && <AccountMessage message={notice.text} error={notice.error} />}
    </form>;
  }

  const current = () => <PasswordField locale={locale} label={s.current} name="current" autoComplete="current-password" />;
  const button = (label: string) => <button className="btn-primary disabled:opacity-50" type="submit" disabled={Boolean(busy)}>
    {busy ? s.waiting : label}
  </button>;

  return <section className="mx-auto max-w-5xl px-4 py-9 sm:px-8 sm:py-14">
    <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
      <h1 className="portfolio-display text-3xl sm:text-5xl">{s.settings}</h1>
      {!forced && <Link href="/admin" className="text-sm text-orange-300 underline">{s.dashboard}</Link>}
    </div>
    {forced && <p className="mb-6 text-orange-300">{s.forced}</p>}
    {!forced && <section aria-label={locale === "ar" ? "حالة استعادة الحساب" : "Recovery readiness"} className="mb-6 rounded-sm border border-neutral-800 bg-neutral-900/55 p-5">
      <h2 className="mb-3 text-base font-semibold">{locale === "ar" ? "حالة استعادة الحساب" : "Recovery readiness"}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0 rounded-sm border border-neutral-800 p-3">
          <p className="text-sm text-neutral-400">{s.email}</p>
          <p className={verifiedEmail ? "mt-1 break-all text-sm text-green-300" : "mt-1 text-sm text-orange-300"}>{verifiedEmail ? s.verified : s.unset}</p>
        </div>
        <div className="rounded-sm border border-neutral-800 p-3">
          <p className="text-sm text-neutral-400">{s.codes}</p>
          <p className={(unusedCodes ?? 0) > 0 ? "mt-1 text-sm text-green-300" : "mt-1 text-sm text-orange-300"}>{s.existingCodes}: {unusedCodes ?? 0}</p>
        </div>
      </div>
      <p className="mt-3 text-sm text-neutral-300">
        {(unusedCodes ?? 0) === 0
          ? (locale === "ar" ? "أنشئ رموزًا احتياطية واحفظها في مدير كلمات المرور حتى تتمكن من استعادة حسابك بدون بريد أو تدخل تقني." : "Generate backup codes and save them in a password manager to recover your account without email or technical assistance.")
          : (locale === "ar" ? "احتفظ بالرموز في مكان آمن. كل رمز يُستخدم مرة واحدة." : "Keep your codes in a safe place. Each code works once.")}
      </p>
    </section>}
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {sectionForm("password", s.change, <>
        {current()}
        <PasswordField locale={locale} label={s.newPassword} name="new" autoComplete="new-password" minLength={12} />
        <PasswordField locale={locale} label={s.confirm} name="confirm" autoComplete="new-password" minLength={12} />
        <p className="text-xs text-neutral-400">{s.passwordHelp}</p>
        {button(s.change)}
      </>)}
      {!forced && <>
        {sectionForm("sessions", locale === "ar" ? "إدارة جلسات تسجيل الدخول" : "Login sessions", <>
          <p className="text-sm text-neutral-400">{locale === "ar" ? "لو جهاز اتفقد أو شكيت في دخول غير مصرح به، سجّل خروج حسابك من كل الأجهزة. ستحتاج إلى تسجيل الدخول مرة أخرى." : "If a device is lost or you suspect unauthorized access, sign this account out on every device. You will need to sign in again."}</p>
          {current()}
          {button(locale === "ar" ? "تسجيل الخروج من جميع الأجهزة" : "Sign out on all devices")}
        </>)}
        {sectionForm("email", s.verify, <>
          <p className="break-all text-sm text-neutral-400">{verifiedEmail || s.unset}</p>
          <AccountField label={s.email} name="email" type="email" autoComplete="email" maxLength={254} dir="ltr" required />
          {current()}
          <div className="flex flex-wrap gap-2">
            {button(s.verifyAction)}
            {verifiedEmail && <button type="submit" value="remove" formNoValidate className="btn-secondary" disabled={Boolean(busy)}>{s.removeEmail}</button>}
          </div>
        </>)}
        {sectionForm("codes", s.codes, <>
          <p className="text-sm text-neutral-400">{s.existingCodes} · {unusedCodes}</p>
          {current()}
          {button((unusedCodes ?? 0) > 0 ? s.generate : (locale === "ar" ? "إنشاء رموز احتياطية" : "Generate backup codes"))}
          {codes.length > 0 && <ul dir="ltr" className="grid gap-2 break-all rounded-sm bg-neutral-950 p-3 font-mono text-xs sm:grid-cols-2">
            {codes.map((code) => <li key={code}>{code}</li>)}
          </ul>}
        </>)}
        {staff.length > 0 && sectionForm("staff", s.staff, <>
          <div className="space-y-2 text-sm">
            <label htmlFor={staffId} className="block">{s.staffUser}</label>
            <select id={staffId} name="staff" className={accountInput} defaultValue="" required>
              <option value="">{s.choose}</option>
              {staff.map((account) => <option key={account.id} value={account.id}>{account.name} ({account.username})</option>)}
            </select>
          </div>
          <PasswordField locale={locale} label={s.ownerPassword} name="current" autoComplete="current-password" />
          {button(s.staff)}
          {temporary && <output dir="ltr" className="block break-all rounded-sm bg-neutral-950 p-3 font-mono text-sm">{temporary}</output>}
        </>)}
      </>}
    </div>
  </section>;
}
