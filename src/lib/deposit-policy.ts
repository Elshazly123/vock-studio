import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "./prisma";
import type { DepositPolicyData } from "./types";

const amount = z.number().finite().min(0).max(1000000).refine(n=>Math.abs(n*100-Math.round(n*100))<0.00001);
export const depositPolicySchema = z.object({
  standardPercent: z.number().int().min(1).max(100),
  lowLocationPercent: z.number().int().min(1).max(100),
  locationThreshold: amount,
  minimumAmount: amount,
}).strict().refine(p=>p.lowLocationPercent>=p.standardPercent,{message:"نسبة اللوكيشن الأقل من الحد لا تقل عن النسبة العامة"});

export async function getDepositPolicy(tx: Prisma.TransactionClient = prisma): Promise<DepositPolicyData> {
  const row=await tx.depositPolicy.findUnique({where:{id:"main"},select:{standardPercent:true,lowLocationPercent:true,locationThreshold:true,minimumAmount:true}});
  if (!row) throw new Error("Deposit policy is not configured");
  return depositPolicySchema.parse(row);
}
