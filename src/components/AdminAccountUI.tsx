"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import Image from "next/image";
import type { Locale } from "@/lib/i18n";

export const adminText = {
  en: {
    login: "Admin sign in", user: "Username", password: "Password", signIn: "Sign in", show: "Show", hide: "Hide",
    forgot: "Forgot password?", recovery: "Recover your account", email: "Verified recovery email",
    send: "Send recovery link", sent: "If this address can receive a recovery link, we’ll send one shortly.",
    backup: "Use a backup code", reset: "Reset password", token: "Recovery token", code: "Backup code",
    newPassword: "New password", confirm: "Confirm new password", current: "Current password",
    back: "Back to sign in", done: "Password saved. Sign in again.", waiting: "Please wait…",
    invalid: "Check the information and try again. Recovery links and codes can only be used once.",
    loginError: "The username or password is incorrect, or the account is temporarily locked.",
    mismatch: "The passwords do not match.", passwordHelp: "Use at least 12 characters and no more than 72 UTF-8 bytes.",
    settings: "Account security", change: "Change password", forced: "Set a new password before continuing to the dashboard.",
    verify: "Verify recovery email", verifyAction: "Send verification link", verifySent: "Open the verification link in this signed-in browser.",
    verified: "Recovery email verified.", removeEmail: "Remove recovery email", removed: "Recovery email removed.",
    unset: "No verified recovery email", unavailable: "Email delivery is unavailable for this address.",
    codes: "Backup codes", generate: "Replace backup codes", saveCodes: "Save these codes now. Each code works once and is shown only here.",
    existingCodes: "Unused codes", staff: "Reset staff password", staffUser: "Staff account", choose: "Choose staff",
    ownerPassword: "Your owner password", temporary: "Share this temporary password privately. Staff must change it at sign-in.",
    limited: "Too many attempts. Try again later.", dashboard: "Back to dashboard", verifyLink: "Verify link",
  },
  ar: {
    login: "تسجيل دخول الإدارة", user: "اسم المستخدم", password: "كلمة السر", signIn: "دخول", show: "إظهار", hide: "إخفاء",
    forgot: "نسيت كلمة السر؟", recovery: "استعادة الحساب", email: "البريد الإلكتروني للاستعادة",
    send: "أرسل رابط الاستعادة", sent: "لو العنوان يقدر يستقبل رابط استعادة، هنبعته قريب.",
    backup: "استخدم رمز احتياطي", reset: "تعيين كلمة سر جديدة", token: "رمز الاستعادة", code: "الرمز الاحتياطي",
    newPassword: "كلمة السر الجديدة", confirm: "تأكيد كلمة السر الجديدة", current: "كلمة السر الحالية",
    back: "الرجوع لتسجيل الدخول", done: "تم حفظ كلمة السر. سجّل دخولك مرة أخرى.", waiting: "لحظات…",
    invalid: "راجع البيانات وحاول تاني. روابط ورموز الاستعادة تُستخدم مرة واحدة.",
    loginError: "اسم المستخدم أو كلمة السر غلط، أو الحساب مقفول مؤقتًا.",
    mismatch: "كلمتا السر غير متطابقتين.", passwordHelp: "استخدم ١٢ حرفًا على الأقل وبحد أقصى ٧٢ بايت بترميز UTF-8.",
    settings: "أمان الحساب", change: "تغيير كلمة السر", forced: "اختار كلمة سر جديدة قبل الدخول للوحة التحكم.",
    verify: "تأكيد بريد الاستعادة", verifyAction: "إرسال رابط التأكيد", verifySent: "افتح رابط التأكيد في نفس المتصفح بعد تسجيل الدخول.",
    verified: "تم تأكيد بريد الاستعادة.", removeEmail: "حذف بريد الاستعادة", removed: "تم حذف بريد الاستعادة.",
    unset: "مفيش بريد استعادة مؤكد", unavailable: "إرسال البريد غير متاح للعنوان ده.",
    codes: "الرموز الاحتياطية", generate: "استبدال الرموز الاحتياطية", saveCodes: "احفظ الرموز دلوقتي. كل رمز يُعرض هنا ويُستخدم مرة واحدة.",
    existingCodes: "رموز غير مستخدمة", staff: "إعادة تعيين كلمة سر عضو", staffUser: "عضو الفريق", choose: "اختر عضوًا",
    ownerPassword: "كلمة سر صاحب الحساب", temporary: "شارك كلمة السر المؤقتة بشكل خاص. العضو لازم يغيّرها عند الدخول.",
    limited: "محاولات كثيرة. حاول بعد شوية.", dashboard: "الرجوع للوحة التحكم", verifyLink: "تأكيد الرابط",
  },
} as const;

export const accountInput = "w-full min-w-0 rounded-sm border border-neutral-700 bg-neutral-950 px-3 py-3 text-sm text-neutral-100 focus:border-orange-500";

export function AdminAccessShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mx-auto grid max-w-5xl px-4 py-10 sm:px-8 sm:py-16 lg:grid-cols-[1fr_1.06fr]">
      <div className="relative hidden min-h-[31rem] overflow-hidden bg-neutral-900 lg:block">
        <Image src="/images/sets/vintage1.jpg" alt="" fill sizes="480px" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-neutral-950/90 via-neutral-950/20 to-transparent" />
        <span aria-hidden="true" className="absolute bottom-7 start-7 text-4xl font-black tracking-tighter">
          VOCK<span className="text-orange-500">©</span>
        </span>
      </div>
      <div className="flex min-w-0 flex-col justify-center border border-neutral-800 bg-[#14100e] p-5 sm:p-10">
        <h1 className="portfolio-display mb-7 text-3xl sm:text-4xl">{title}</h1>
        {children}
      </div>
    </section>
  );
}

export function AccountField({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId();
  return <div className="space-y-2">
    <label htmlFor={id} className="block text-sm font-medium">{label}</label>
    <input {...props} id={id} className={accountInput} />
  </div>;
}

export function PasswordField({ locale, label, ...props }: InputHTMLAttributes<HTMLInputElement> & { locale: Locale; label: string }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const s = adminText[locale];
  return <div className="space-y-2">
    <label htmlFor={id} className="block text-sm font-medium">{label}</label>
    <div className="flex gap-2">
      <input {...props} id={id} type={visible ? "text" : "password"} className={accountInput} dir="ltr" required />
      <button type="button" aria-controls={id} aria-pressed={visible} onClick={() => setVisible(!visible)}
        className="shrink-0 rounded-sm border border-neutral-700 px-3 text-xs hover:border-orange-500">
        {visible ? s.hide : s.show}
      </button>
    </div>
  </div>;
}

export function AccountMessage({ message, error = false }: { message: string; error?: boolean }) {
  return <p role={error ? "alert" : "status"} className={error ? "text-sm text-red-300" : "text-sm text-orange-300"}>{message}</p>;
}
