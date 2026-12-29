import {redirect} from "next/navigation";
import AdminShell from "@/components/AdminShell";
import BulbulOperationsPanel from "@/components/BulbulOperationsPanel";
import {getAccountSession} from "@/lib/session";
import {getLocale} from "@/lib/locale";
import {workModules} from "@/lib/bulbul-operations-policy";
export const dynamic="force-dynamic";
export const metadata={title:"Bulbul Operations",robots:{index:false,follow:false}};
export default async function BulbulWorkPage(){
 const session=await getAccountSession();
 if(!session)return redirect("/admin/login");
 if(session.mustChangePassword)return redirect("/admin/account");
 if(!workModules(session).length)return redirect("/admin");
 const {sessionVersion,mustChangePassword,...user}=session;
 const locale=await getLocale();
 return <AdminShell user={user} locale={locale} active="bulbul"><BulbulOperationsPanel locale={locale} owner={user.isOwner}/></AdminShell>;
}
