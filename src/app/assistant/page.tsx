import {getLocale} from "@/lib/locale";
import StudioAssistant from "@/components/StudioAssistant";
import {getAiControl} from "@/lib/ai-foundation-store";
import {permittedModelCalls} from "@/lib/ai-foundation-policy";
export const dynamic="force-dynamic";
export const metadata={title:"VOCK Studio Assistant",robots:{index:false,follow:false}};
export default async function AssistantPage({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const lang=(await searchParams).lang;
 const locale=lang==="ar"||lang==="en"?lang:await getLocale();
 const control=await getAiControl();
 return <div className="mx-auto max-w-4xl px-4 py-12 sm:px-8"><StudioAssistant mode="customer" locale={locale} modelEnabled={permittedModelCalls(control,process.env)>0} enabled={control.customerEnabled} topics={control.customerTopics}/></div>
}
