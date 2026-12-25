import { createHash, createHmac, randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { assertSigningSecret } from "./auth";
import { serializable } from "./booking-rules";
import { prisma } from "./prisma";

export const RESET_TTL_MS = 15 * 60 * 1000;
export const passwordInput = z.string().min(12).refine((value) => Buffer.byteLength(value) <= 72);
export const emailInput = z.string().trim().max(254).toLowerCase().pipe(z.email());
export const resetTokenInput = z.string().regex(/^(?:[A-Za-z0-9_-]{43}|[a-f0-9]{64})$/);
export const backupInput = z.string().trim().max(35).transform((value) => value.replace(/-/g, "").toLowerCase())
  .pipe(z.string().regex(/^[a-f0-9]{32}$/));

export type AccountEvent =
  | "password.reset_requested" | "password.recovery_failed" | "password.recovered"
  | "password.backup_used" | "password.operator_issued" | "password.operator_redeemed"
  | "password.changed" | "password.staff_reset" | "recovery.email_requested"
  | "recovery.email_verified" | "recovery.email_removed" | "recovery.email_delivery_failed"
  | "recovery.codes_replaced" | "login.succeeded" | "login.locked" | "session.revoked_all";

export function secretDigest(secret: string) {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

export function newAccountToken() {
  return randomBytes(32).toString("base64url");
}

export function newBackupCode() {
  return randomBytes(16).toString("hex").match(/.{8}/g)!.join("-");
}

export async function auditAccount(tx: Prisma.TransactionClient, event: AccountEvent, memberId?: string, actorId?: string) {
  await tx.accountAudit.create({ data: { event, memberId, actorId }, select: { id: true } });
}

export async function takeRecoveryLimit(scope: string, key: string, maximum: number, now = new Date()) {
  const bucket = Math.floor(now.getTime() / RESET_TTL_MS);
  const digest = createHmac("sha256", assertSigningSecret()).update(JSON.stringify([scope, key, bucket])).digest("hex");
  const expires = new Date((bucket + 1) * RESET_TTL_MS);
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    INSERT INTO "AccountRateLimit" ("id", "hits", "expiresAt") VALUES (${digest}, 1, ${expires})
    ON CONFLICT ("id") DO UPDATE SET "hits" = "AccountRateLimit"."hits" + 1
    WHERE "AccountRateLimit"."hits" < ${maximum} RETURNING "id"
  `;
  return rows.length === 1;
}

export async function storeAccountToken(tx: Prisma.TransactionClient, member: { id: string; sessionVersion: number },
  purpose: "reset" | "verify_email", email?: string) {
  const token = newAccountToken();
  await tx.accountToken.create({
    data: { digest: secretDigest(token), memberId: member.id, version: member.sessionVersion, purpose,
      email, expiresAt: new Date(Date.now() + RESET_TTL_MS) },
    select: { id: true },
  });
  return token;
}

export async function replacePassword(tx: Prisma.TransactionClient, account: { id: string; sessionVersion: number },
  passwordHash: string, event: AccountEvent, actorId?: string, forceChange = false) {
  const updated = await tx.teamMember.updateMany({
    where: { id: account.id, sessionVersion: account.sessionVersion },
    data: { passwordHash, sessionVersion: { increment: 1 }, mustChangePassword: forceChange, failedAttempts: 0, lockedUntil: null },
  });
  if (updated.count !== 1) return false;
  if (forceChange) {
    await tx.accountBackupCode.updateMany({ where: { memberId: account.id, usedAt: null }, data: { usedAt: new Date() } });
  }
  await auditAccount(tx, event, account.id, actorId);
  return true;
}

export async function revokeAccountSessions(tx: Prisma.TransactionClient, account: { id:string; sessionVersion:number }) {
  const changed=await tx.teamMember.updateMany({
    where:{id:account.id,sessionVersion:account.sessionVersion,mustChangePassword:false,
      OR:[{lockedUntil:null},{lockedUntil:{lte:new Date()}}]},
    data:{sessionVersion:{increment:1}},
  });
  if(changed.count !== 1) return false;
  await auditAccount(tx,"session.revoked_all",account.id,account.id);
  return true;
}

const staleAccount = new Error("Recovery account state changed");

async function recoveryTransaction(work: (tx: Prisma.TransactionClient) => Promise<boolean>) {
  try {
    return await serializable(work);
  } catch (error) {
    if (error === staleAccount) return false;
    throw error;
  }
}

export async function redeemAccountReset(token: string, passwordHash: string) {
  if (!resetTokenInput.safeParse(token).success) return false;
  return recoveryTransaction(async (tx) => {
    const now = new Date();
    const row = await tx.accountToken.findUnique({
      where: { digest: secretDigest(token) },
      select: { id: true, purpose: true, memberId: true, version: true, usedAt: true, expiresAt: true,
        member: { select: { sessionVersion: true, isOwner: true } } },
    });
    if (!row || row.usedAt || row.expiresAt <= now || row.version !== row.member.sessionVersion ||
      (row.purpose !== "reset" && (row.purpose !== "operator_reset" || !row.member.isOwner))) return false;
    const updated = await tx.accountToken.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now },
    });
    if (updated.count !== 1) return false;
    const changed = await replacePassword(tx, { id: row.memberId, sessionVersion: row.version }, passwordHash,
      row.purpose === "operator_reset" ? "password.operator_redeemed" : "password.recovered");
    if (!changed) throw staleAccount;
    return true;
  });
}

export async function redeemBackupCode(username: string, code: string, passwordHash: string) {
  const parsed = backupInput.safeParse(code);
  if (!parsed.success) return false;
  return recoveryTransaction(async (tx) => {
    const row = await tx.accountBackupCode.findUnique({
      where: { digest: secretDigest(parsed.data) },
      select: { id: true, usedAt: true, member: { select: { id: true, username: true, sessionVersion: true } } },
    });
    if (!row || row.usedAt || row.member.username !== username) return false;
    const claimed = await tx.accountBackupCode.updateMany({
      where: { id: row.id, usedAt: null }, data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) return false;
    if (!await replacePassword(tx, row.member, passwordHash, "password.backup_used")) throw staleAccount;
    return true;
  });
}
