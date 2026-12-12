import AdminAccessForm from "@/components/AdminAccessForm";
import { getLocale } from "@/lib/locale";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" } as const;

export default async function Page() {
  return <AdminAccessForm locale={await getLocale()} mode="verify" />;
}
