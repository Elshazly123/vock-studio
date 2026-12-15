import { PrismaClient } from "@prisma/client";
import { verifyPreviewEnvironment, verifyProductionEnvironment, applicationDatabaseUrl } from "./deployment";

verifyPreviewEnvironment();
verifyProductionEnvironment();

// نمط الـ singleton عشان منفتحش اتصالات كتير بقاعدة البيانات
// في وضع التطوير مع Hot Reload الخاص بـ Next.js.
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(process.env.VERCEL_ENV === "production" ? { datasourceUrl: applicationDatabaseUrl() } : {}),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : [],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
