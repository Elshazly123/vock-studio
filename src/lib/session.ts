import { cookies, headers } from "next/headers";
import { adminHostAllowed } from "./admin-host";
import { prisma } from "./prisma";
import { verifyAdminAccess, SESSION_COOKIE_NAME, teamSelect } from "./auth";

export async function getAccountSession() {
  if (!adminHostAllowed((await headers()).get("host"))) return null;
  const token = verifyAdminAccess((await cookies()).get(SESSION_COOKIE_NAME)?.value);
  if (!token) return null;
  return prisma.teamMember.findUnique({
    where: { id: token.id, sessionVersion: token.version, OR: [{ lockedUntil: null }, { lockedUntil: { lte: new Date() } }] },
    select: { ...teamSelect, sessionVersion: true, mustChangePassword: true },
  });
}

export async function getCurrentUser() {
  const session = await getAccountSession();
  if (!session || session.mustChangePassword) return null;
  const { sessionVersion, mustChangePassword, ...user } = session;
  return user;
}
