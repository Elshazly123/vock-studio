"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Locale } from "@/lib/i18n";
import { login } from "@/lib/admin-actions";
import { requestPasswordReset, resetPassword, verifyRecoveryEmail } from "@/lib/account-actions";
import { AccountField, AccountMessage, AdminAccessShell, PasswordField, adminText } from "./AdminAccountUI";

type Mode = "login" | "forgot" | "reset" | "verify";

export default function AdminAccessForm({ locale, mode, initialBackup = false }: { locale: Locale; mode: Mode; initialBackup?: boolean }) {
  const s = adminText[locale];
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [token, setToken] = useState("");
  const [useBackup, setUseBackup] = useState(initialBackup);

  useEffect(() => {
    if (mode !== "reset" && mode !== "verify") return;
    function readFragment() {
      const fragment = new URLSearchParams(location.hash.slice(1)).get("token");
      if (fragment) {
        setToken(fragment);
        history.replaceState(history.state, "", location.pathname + location.search);
      }
    }
    readFragment();
    window.addEventListener("hashchange", readFragment);
    return () => window.removeEventListener("hashchange", readFragment);
  }, [mode]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const input = (key: string) => String(fields.get(key) ?? "");
    setBusy(true);
    setFailed(false);
    setMessage("");
    try {
      if (mode === "login") {
        const result = await login(input("username"), input("password"));
        if ("error" in result) throw new Error(s.loginError);
        router.replace(result.mustChangePassword ? "/admin/account" : "/admin");
        router.refresh();
      } else if (mode === "forgot") {
        await requestPasswordReset(input("email"));
        setMessage(s.sent);
      } else if (mode === "verify") {
        const result = await verifyRecoveryEmail(token);
        if ("error" in result) throw new Error(s.invalid);
        setToken("");
        setMessage(s.verified);
      } else {
        if (input("password") !== input("confirm")) throw new Error(s.mismatch);
        const result = await resetPassword({
          ...(useBackup ? { username: input("username"), backupCode: input("code") } : { token }),
          password: input("password"),
        });
        if ("error" in result) throw new Error(s.invalid);
        router.replace("/admin/login");
        router.refresh();
      }
    } catch (error) {
      setFailed(mode !== "forgot");
      const messages: readonly string[] = [s.loginError, s.mismatch, s.invalid];
      setMessage(mode === "forgot" ? s.sent : error instanceof Error && messages.includes(error.message) ? error.message : s.invalid);
    } finally {
      setBusy(false);
    }
  }

  return <AdminAccessShell title={{ login: s.login, forgot: s.recovery, reset: s.reset, verify: s.verify }[mode]}>
    <form onSubmit={submit} className="space-y-4">
      {(mode === "login" || (mode === "reset" && useBackup)) &&
        <AccountField label={s.user} placeholder={s.user} name="username" autoComplete="username" maxLength={100} required />}
      {mode === "login" &&
        <PasswordField locale={locale} label={s.password} placeholder={s.password} name="password" autoComplete="current-password" />}
      {mode === "forgot" && <AccountField label={s.email} name="email" type="email" maxLength={254} autoComplete="email" required />}
      {((mode === "reset" && !useBackup) || mode === "verify") &&
        <AccountField label={s.token} name="token" value={token} onChange={(event) => setToken(event.target.value.trim())}
          autoComplete="off" spellCheck={false} dir="ltr" maxLength={64} required />}
      {mode === "reset" && useBackup &&
        <AccountField label={s.code} name="code" autoComplete="off" spellCheck={false} dir="ltr" maxLength={35} required />}
      {mode === "reset" && <>
        <PasswordField locale={locale} label={s.newPassword} name="password" autoComplete="new-password" minLength={12} />
        <PasswordField locale={locale} label={s.confirm} name="confirm" autoComplete="new-password" minLength={12} />
        <p className="text-xs text-neutral-400">{s.passwordHelp}</p>
      </>}
      {message && <AccountMessage message={message} error={failed} />}
      <button className="btn-primary w-full disabled:opacity-50" type="submit" disabled={busy}>
        {busy ? s.waiting : { login: s.signIn, forgot: s.send, reset: s.reset, verify: s.verifyLink }[mode]}
      </button>
    </form>
    <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-orange-300">
      {mode === "login" && <Link href="/admin/forgot-password">{s.forgot}</Link>}
      {mode === "forgot" && <Link href="/admin/reset-password?method=backup">{s.backup}</Link>}
      {mode === "reset" && <button type="button" className="text-start underline" onClick={() => setUseBackup(!useBackup)}>
        {useBackup ? s.token : s.backup}
      </button>}
      {mode === "verify" && <Link href="/admin/account">{s.settings}</Link>}
      {mode !== "login" && <Link href="/admin/login">{s.back}</Link>}
    </div>
  </AdminAccessShell>;
}
