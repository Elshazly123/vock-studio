import {redirect} from "next/navigation";
import AdminShell from "@/components/AdminShell";
import StudioManagerPanel from "@/components/StudioManagerPanel";
import {getAccountSession} from "@/lib/session";
import {getLocale} from "@/lib/locale";
import {managerReportAllowed} from "@/lib/ai-assistant-policy";
import {getAiControl} from "@/lib/ai-foundation-store";
import {scopedManagerReportControl} from "@/lib/ai-foundation-policy";
export const dynamic="force-dynamic";
export const metadata={title:"VOCK AI Manager",robots:{index:false,follow:false}};
export default async function AiManagerPage(){
 const session=await getAccountSession();
 if(!session)return redirect("/admin/login");
 if(session.mustChangePassword)return redirect("/admin/account");
 if(!managerReportAllowed(session))return redirect("/admin");
 const {sessionVersion,mustChangePassword,...user}=session;
 const locale=await getLocale(),control=scopedManagerReportControl(await getAiControl(),user);
 return <AdminShell user={user} locale={locale} active="ai"><StudioManagerPanel locale={locale} enabled={control.managerEnabled} topics={control.managerTopics} owner={user.isOwner}/></AdminShell>;
}
