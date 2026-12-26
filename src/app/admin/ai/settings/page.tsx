import {redirect} from "next/navigation";
import AdminShell from "@/components/AdminShell";
import AiControlPanel from "@/components/AiControlPanel";
import {getLocale} from "@/lib/locale";
import {getCurrentUser} from "@/lib/session";
import {managerAllowed} from "@/lib/ai-assistant-policy";
import {getAiControlView} from "@/lib/ai-foundation-store";
export const dynamic="force-dynamic";
export const metadata={title:"VOCK AI Controls",robots:{index:false,follow:false}};
export default async function AiSettings(){
 const user=await getCurrentUser();if(!user)return redirect("/admin/login");if(!managerAllowed(user))return redirect("/admin");
 const locale=await getLocale();const data=await getAiControlView();
 return <AdminShell user={user} locale={locale} active="ai"><AiControlPanel initial={data} locale={locale}/></AdminShell>
}
