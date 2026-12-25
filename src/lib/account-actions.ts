"use server";

import { after } from "next/server";
import { cookies, headers } from "next/headers";
import { adminHostAllowed } from "./admin-host";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { hashPassword, verifyPassword, SESSION_COOKIE_NAME } from "./auth";
import { getAccountSession } from "./session";
import { prisma } from "./prisma";
import { recordId, serializable } from "./booking-rules";
import { accountEmailConfig, sendAccountLink } from "./account-email";
import {
  auditAccount, backupInput, emailInput, newAccountToken, newBackupCode, passwordInput,
  redeemAccountReset, redeemBackupCode, replacePassword, revokeAccountSessions, resetTokenInput, secretDigest, storeAccountToken, takeRecoveryLimit,
} from "./account-recovery";

const invalid = { error: "invalid" } as const;
const limited = { error: "limited" } as const;
const ok = { ok: true } as const;
const usernameInput = z.string().trim().min(1).max(100);
const currentInput = z.string().min(1).refine((value) => Buffer.byteLength(value) <= 72);

async function allow(scope: string, key: string, perKey: number) {
  // The platform-provided header is consulted only on Vercel. Every target
  // also has a separate limit and all recovery traffic has a shared ceiling.
  const request = await headers();
  const network = process.env.VERCEL === "1" ? request.get("x-vercel-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) : undefined;
  return await takeRecoveryLimit(scope + ":global", "all", 150) &&
    (!network || await takeRecoveryLimit(scope + ":network", network, 20)) &&
    await takeRecoveryLimit(scope + ":target", key.trim().toLowerCase(), perKey);
}

async function authenticate(currentPassword: string, allowForced = false) {
  if (!currentInput.safeParse(currentPassword).success) return null;
  const session = await getAccountSession();
  if (!session || (session.mustChangePassword && !allowForced)) return null;
  if (!await allow("account-proof", session.id, 10)) return null;
  const row = await prisma.teamMember.findUnique({
    where: { id: session.id, sessionVersion: session.sessionVersion },
    select: { id: true, sessionVersion: true, passwordHash: true },
  });
  return row && await verifyPassword(currentPassword, row.passwordHash) ? row : null;
}

export async function requestPasswordReset(email: string) {
  if (!adminHostAllowed((await headers()).get("host"))) return ok;
  const input = emailInput.safeParse(email);
  if (!input.success || !await allow("recovery-link", input.data, 4)) return ok;
  // Defer lookup and provider I/O for every syntactically valid request so
  // public response time does not depend on whether the address is registered.
  after(async () => {
    const delivery = accountEmailConfig(input.data);
    if (!delivery) return;
    const issued = await serializable(async (tx) => {
      const member = await tx.teamMember.findUnique({ where: { recoveryEmail: input.data }, select: { id: true, sessionVersion: true } });
      if (!member) return null;
      const token = await storeAccountToken(tx, member, "reset");
      await auditAccount(tx, "password.reset_requested", member.id);
      return { token, memberId: member.id };
    });
    if (issued && !await sendAccountLink(delivery, input.data, "reset", issued.token)) {
      await auditAccount(prisma, "recovery.email_delivery_failed", issued.memberId);
    }
  });
  return ok;
}

export async function resetPassword(input: { token?: string; username?: string; backupCode?: string; password: string }) {
  if (!adminHostAllowed((await headers()).get("host"))) return invalid;
  const parsed = z.object({
    token: resetTokenInput.optional(), username: usernameInput.optional(), backupCode: z.string().max(35).optional(),
    password: passwordInput,
  }).safeParse(input);
  if (!parsed.success) return invalid;
  const { token, username, backupCode, password } = parsed.data;
  if (token ? username || backupCode : !username || !backupCode || !backupInput.safeParse(backupCode).success) return invalid;
  if (!await allow("redemption", token ? secretDigest(token) : username!, 8)) return invalid;
  const hash = await hashPassword(password);
  const accepted = token ? await redeemAccountReset(token, hash) : await redeemBackupCode(username!, backupCode!, hash);
  if (!accepted) {
    await auditAccount(prisma, "password.recovery_failed");
    return invalid;
  }
  (await cookies()).delete(SESSION_COOKIE_NAME);
  return ok;
}

export async function changeAccountPassword(currentPassword: string, newPassword: string) {
  if (!passwordInput.safeParse(newPassword).success || currentPassword === newPassword) return invalid;
  const account = await authenticate(currentPassword, true);
  if (!account) return invalid;
  const hash = await hashPassword(newPassword);
  if (!await serializable((tx) => replacePassword(tx, account, hash, "password.changed", account.id))) return invalid;
  (await cookies()).delete(SESSION_COOKIE_NAME);
  return ok;
}

export async function revokeAllAdminSessions(currentPassword: string) {
  const account=await authenticate(currentPassword);
  if(!account || !await serializable(tx=>revokeAccountSessions(tx,account))) return invalid;
  (await cookies()).delete(SESSION_COOKIE_NAME);
  return ok;
}

export async function requestRecoveryEmail(email: string, currentPassword: string) {
  const input = emailInput.safeParse(email);
  if (!input.success) return invalid;
  const account = await authenticate(currentPassword);
  if (!account) return invalid;
  if (!await allow("email-verification", account.id, 4)) return limited;
  const delivery = accountEmailConfig(input.data);
  if (!delivery) return { error: "emailUnavailable" } as const;
  const token = await serializable(async (tx) => {
    const generated = await storeAccountToken(tx, account, "verify_email", input.data);
    await auditAccount(tx, "recovery.email_requested", account.id, account.id);
    return generated;
  });
  if (!await sendAccountLink(delivery, input.data, "verify_email", token)) {
    await auditAccount(prisma, "recovery.email_delivery_failed", account.id, account.id);
    return { error: "emailUnavailable" } as const;
  }
  return ok;
}

export async function verifyRecoveryEmail(token: string) {
  const session = await getAccountSession();
  if (!session || session.mustChangePassword || !resetTokenInput.safeParse(token).success ||
      !await allow("verify-link", session.id, 8)) return invalid;
  try {
    return await serializable(async (tx) => {
      const now = new Date();
      const row = await tx.accountToken.findUnique({
        where: { digest: secretDigest(token) },
        select: { memberId: true, version: true, purpose: true, usedAt: true, expiresAt: true, email: true },
      });
      if (!row || row.memberId !== session.id || row.version !== session.sessionVersion || row.purpose !== "verify_email" ||
          row.expiresAt <= now || row.usedAt || !row.email) return invalid;
      const updated = await tx.teamMember.updateMany({
        where: { id: session.id, sessionVersion: session.sessionVersion }, data: { recoveryEmail: row.email },
      });
      if (updated.count !== 1) return invalid;
      await tx.accountToken.updateMany({
        where: { memberId: session.id, usedAt: null, purpose: { in: ["verify_email", "reset"] } }, data: { usedAt: now },
      });
      await auditAccount(tx, "recovery.email_verified", session.id, session.id);
      return ok;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return invalid;
    throw error;
  }
}

export async function removeRecoveryEmail(currentPassword: string) {
  const account = await authenticate(currentPassword);
  if (!account) return invalid;
  return serializable(async (tx) => {
    const changed = await tx.teamMember.updateMany({
      where: { id: account.id, sessionVersion: account.sessionVersion }, data: { recoveryEmail: null },
    });
    if (!changed.count) return invalid;
    await tx.accountToken.updateMany({
      where: { memberId: account.id, usedAt: null, purpose: { in: ["verify_email", "reset"] } }, data: { usedAt: new Date() },
    });
    await auditAccount(tx, "recovery.email_removed", account.id, account.id);
    return ok;
  });
}

export async function generateBackupCodes(currentPassword: string) {
  const account = await authenticate(currentPassword);
  if (!account) return invalid;
  const codes = Array.from({ length: 8 }, newBackupCode);
  return serializable(async (tx) => {
    const row = await tx.teamMember.findUnique({ where: { id: account.id, sessionVersion: account.sessionVersion }, select: { id: true } });
    if (!row) return invalid;
    // Write the member row to serialize rotation with password changes and
    // other rotations without incrementing the session version.
    await tx.teamMember.update({ where: { id: row.id }, data: { sessionVersion: account.sessionVersion }, select: { id: true } });
    await tx.accountBackupCode.updateMany({ where: { memberId: row.id, usedAt: null }, data: { usedAt: new Date() } });
    await tx.accountBackupCode.createMany({
      data: codes.map((code) => ({ memberId: row.id, digest: secretDigest(code.replace(/-/g, "")) })),
    });
    await auditAccount(tx, "recovery.codes_replaced", row.id, row.id);
    return { codes };
  });
}

export async function resetStaffPassword(id: string, ownerPassword: string) {
  if (!recordId.safeParse(id).success) return invalid;
  const owner = await getAccountSession();
  if (!owner?.isOwner || owner.mustChangePassword || owner.id === id) return invalid;
  const authenticated = await authenticate(ownerPassword);
  if (!authenticated || authenticated.id !== owner.id || authenticated.sessionVersion !== owner.sessionVersion) return invalid;
  const temporaryPassword = newAccountToken();
  const hash = await hashPassword(temporaryPassword);
  return serializable(async (tx) => {
    const actor = await tx.teamMember.findUnique({
      where: { id: owner.id, isOwner: true, mustChangePassword: false, sessionVersion: owner.sessionVersion },
      select: { id: true },
    });
    if (!actor) return invalid;
    const staff = await tx.teamMember.findUnique({ where: { id, isOwner: false }, select: { id: true, sessionVersion: true } });
    if (!staff || !await replacePassword(tx, staff, hash, "password.staff_reset", owner.id, true)) return invalid;
    return { temporaryPassword };
  });
}
