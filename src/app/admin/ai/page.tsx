import {redirect} from "next/navigation";
import AdminShell from "@/components/AdminShell";
import StudioAssistant from "@/components/StudioAssistant";
import {getCurrentUser} from "@/lib/session";
import {getLocale} from "@/lib/locale";
import {managerAllowed} from "@/lib/ai-assistant-policy";
import {getAiControl} from "@/lib/ai-foundation-store";
import {permittedModelCalls} from "@/lib/ai-foundation-policy";
import Link from "next/link";
export const dynamic="force-dynamic";
export const metadata={title:"VOCK AI Manager",robots:{index:false,follow:false}};
export default async function AiManagerPage(){
 const user=await getCurrentUser();
 if(!user)return redirect("/admin/login");
 if(!managerAllowed(user))return redirect("/admin");
 const locale=await getLocale(),control=await getAiControl();
 return <AdminShell user={user} locale={locale} active="ai"><div className="mb-4 flex justify-end"><Link href="/admin/ai/settings" className="va-link-button">{locale==="ar"?"صلاحيات وسجل الذكاء الاصطناعي":"AI controls & audit"}</Link></div><StudioAssistant mode="manager" locale={locale} modelEnabled={permittedModelCalls(control,process.env)>0} enabled={control.managerEnabled} topics={control.managerTopics}/></AdminShell>;
}
