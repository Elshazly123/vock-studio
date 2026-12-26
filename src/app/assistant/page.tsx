import {getLocale} from "@/lib/locale";
import StudioAssistant from "@/components/StudioAssistant";
import {gatewayEnabled} from "@/lib/ai-assistant-policy";
export const metadata={title:"VOCK Studio Assistant",robots:{index:false,follow:false}};
export default async function AssistantPage({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const lang=(await searchParams).lang;
 const locale=lang==="ar"||lang==="en"?lang:await getLocale();
 return <div className="mx-auto max-w-4xl px-4 py-12 sm:px-8"><StudioAssistant mode="customer" locale={locale} modelEnabled={gatewayEnabled(process.env)}/></div>
}
