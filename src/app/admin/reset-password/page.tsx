import AdminAccessForm from "@/components/AdminAccessForm";
import { getLocale } from "@/lib/locale";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" } as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ method?: string }> }) {
  return <AdminAccessForm locale={await getLocale()} mode="reset" initialBackup={(await searchParams).method === "backup"} />;
}
