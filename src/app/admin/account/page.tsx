import { redirect } from "next/navigation";
import AccountSecuritySettings from "@/components/AccountSecuritySettings";
import { getAccountSession } from "@/lib/session";
import { getLocale } from "@/lib/locale";
import { prisma } from "@/lib/prisma";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" } as const;

export default async function AccountPage() {
  const [session, locale] = await Promise.all([getAccountSession(), getLocale()]);
  if (!session) redirect("/admin/login");
  if (session.mustChangePassword) return <AccountSecuritySettings locale={locale} forced staff={[]} />;
  const [account, unusedCodes, staff] = await Promise.all([
    prisma.teamMember.findUnique({ where: { id: session.id }, select: { recoveryEmail: true } }),
    prisma.accountBackupCode.count({ where: { memberId: session.id, usedAt: null } }),
    session.isOwner ? prisma.teamMember.findMany({ where: { isOwner: false },
      select: { id: true, username: true, name: true }, orderBy: { name: "asc" } }) : [],
  ]);
  return <AccountSecuritySettings locale={locale} forced={false} verifiedEmail={account?.recoveryEmail} unusedCodes={unusedCodes} staff={staff} />;
}
