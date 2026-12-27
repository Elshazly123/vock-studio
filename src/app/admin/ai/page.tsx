import {redirect} from "next/navigation";
import AdminShell from "@/components/AdminShell";
import StudioManagerPanel from "@/components/StudioManagerPanel";
import {getCurrentUser} from "@/lib/session";
import {getLocale} from "@/lib/locale";
import {managerAllowed} from "@/lib/ai-assistant-policy";
import {getAiControl} from "@/lib/ai-foundation-store";
export const dynamic="force-dynamic";
export const metadata={title:"VOCK AI Manager",robots:{index:false,follow:false}};
export default async function AiManagerPage(){
 const user=await getCurrentUser();
 if(!user)return redirect("/admin/login");
 if(!managerAllowed(user))return redirect("/admin");
 const locale=await getLocale(),control=await getAiControl();
 return <AdminShell user={user} locale={locale} active="ai"><StudioManagerPanel locale={locale} enabled={control.managerEnabled} topics={control.managerTopics}/></AdminShell>;
}
