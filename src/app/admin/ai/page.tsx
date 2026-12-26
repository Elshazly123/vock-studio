import {redirect} from "next/navigation";
import AdminShell from "@/components/AdminShell";
import StudioAssistant from "@/components/StudioAssistant";
import {getCurrentUser} from "@/lib/session";
import {getLocale} from "@/lib/locale";
import {managerAllowed,gatewayEnabled} from "@/lib/ai-assistant-policy";
export const dynamic="force-dynamic";
export const metadata={title:"VOCK AI Manager",robots:{index:false,follow:false}};
export default async function AiManagerPage(){
 const user=await getCurrentUser();
 if(!user)return redirect("/admin/login");
 if(!managerAllowed(user))return redirect("/admin");
 const locale=await getLocale();
 return <AdminShell user={user} locale={locale} active="ai"><StudioAssistant mode="manager" locale={locale} modelEnabled={gatewayEnabled(process.env)}/></AdminShell>;
}
