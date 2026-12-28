import {recordIncident,recordIncidentCode} from "@/lib/incidents";
import {prisma} from "@/lib/prisma";
import {whatsappConfig} from "@/lib/whatsapp-config";
import {validSignature,safeEqual,validPrevious,egyptPhone,deliveryErrorCode} from "@/lib/whatsapp-policy";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(req:Request){
 const c=whatsappConfig(),p=new URL(req.url).searchParams,ch=p.get("hub.challenge");
 if(!c.webhookEnabled||p.get("hub.mode")!=="subscribe"||!safeEqual(p.get("hub.verify_token")??"",c.verifyToken)||!ch||!/^\d{1,100}$/.test(ch))return new Response("Forbidden",{status:403});
 return new Response(ch,{headers:{"Content-Type":"text/plain"}});
}
type Event={entry?:{id?:string;changes?:{field?:string;value?:{metadata?:{phone_number_id?:string};statuses?:{id?:string;status?:string;recipient_id?:string;biz_opaque_callback_data?:string;errors?:unknown}[];messages?:{from?:string;text?:{body?:string}}[]}}[]}[]};
export async function POST(req:Request){
 const c=whatsappConfig();if(!c.webhookEnabled)return new Response("Disabled",{status:403});
 const size=Number(req.headers.get("content-length")??0);if(size>512000)return new Response("Too large",{status:413});
 const raw=await req.text();if(Buffer.byteLength(raw)>512000)return new Response("Too large",{status:413});
 if(!validSignature(raw,req.headers.get("x-hub-signature-256"),c.appSecret))return new Response("Forbidden",{status:403});
 let e:Event;try{e=JSON.parse(raw);}catch{return new Response("Bad request",{status:400});}
 try{
 for(const entry of e.entry??[]){
  if(entry.id!==c.wabaId)continue;
  for(const change of entry.changes??[]){
   const v=change.value;if(change.field!=="messages"||v?.metadata?.phone_number_id!==c.phoneId)continue;
   for(const m of v.messages??[]){
    const phone=egyptPhone(m.from),body=m.text?.body?.trim().toLowerCase();
    if(phone&&body&&["stop","unsubscribe","إلغاء الاشتراك","الغاء الاشتراك","إيقاف الرسائل","ايقاف الرسائل"].includes(body))await prisma.whatsAppOptOut.upsert({where:{phone},create:{phone},update:{}});
   }
   for(const s of v.statuses??[]){
    const phone=egyptPhone(s.recipient_id),id=s.id,status=s.status;
    if(!phone||!id||!status||!Object.prototype.hasOwnProperty.call(validPrevious,status)||!/^wamid\.[A-Za-z0-9_+=/-]{1,500}$/.test(id))continue;
    const opaque=s.biz_opaque_callback_data;
    const where=opaque&&/^[a-f0-9-]{36}$/.test(opaque)?{OR:[{metaId:id},{id:opaque,metaId:null}]}:{metaId:id};
    const errorCode=status==="failed"?deliveryErrorCode(s.errors):null;
    const updated=await prisma.whatsAppMessage.updateMany({where:{...where,recipient:phone,status:{in:validPrevious[status]}},data:{status,metaId:id,errorCode}});
    if(status==="failed"&&updated.count>0){
     const code=errorCode?.split("/")[0];
     await recordIncidentCode("whatsapp.webhook",code==="190"||code==="10"||code==="131005"?"provider_auth":code==="130429"?"provider_rate":code==="131016"?"provider_unavailable":code?.startsWith("132")?"provider_template":"provider_rejected");
    }
    // A repeated, authenticated failure may supply a previously absent code.
    // Never replace an existing code or downgrade a delivered/read message.
    if(status==="failed"&&errorCode&&updated.count===0)await prisma.whatsAppMessage.updateMany({where:{metaId:id,recipient:phone,status:"failed",errorCode:null},data:{errorCode}});
   }
  }
 }
 }catch(error){await recordIncident("whatsapp.webhook",error);return new Response("Retry",{status:503});}
 return new Response("OK");
}
