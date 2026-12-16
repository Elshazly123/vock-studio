import { redirect } from "next/navigation";
import { getAccountSession } from "@/lib/session";
import { getDepositPolicy } from "@/lib/deposit-policy";
import QuotationDraft from "@/components/QuotationDraft";

export const dynamic = "force-dynamic";
export default async function QuotationPage() {
  const session=await getAccountSession();
  if(!session) redirect("/admin/login");
  if(session.mustChangePassword) redirect("/admin/account");
  if(!session.isOwner&&!session.canQuotations) redirect("/admin");
  const policy=await getDepositPolicy();
  return <QuotationDraft defaultDeposit={policy.standardPercent}/>;
}
