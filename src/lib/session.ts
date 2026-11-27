import { cookies } from "next/headers";
import { prisma } from "./prisma";
import { verifyAccess, SESSION_COOKIE_NAME, teamSelect } from "./auth";

export async function getCurrentUser() {
  const id = verifyAccess("admin", (await cookies()).get(SESSION_COOKIE_NAME)?.value);
  if (!id) return null;
  return prisma.teamMember.findUnique({
    where: { id, OR: [{ lockedUntil: null }, { lockedUntil: { lte: new Date() } }] },
    select: teamSelect,
  });
}
