export const operations=["booking.create","booking.proof","booking.confirm","booking.edit","booking.cancel","booking.archive","booking.manual","booking.payment","booking.wallet","wallet.sale","wallet.quote","wallet.manage","wallet.lookup","wallet.report","wallet.history","wallet.reminder","wallet.code","wallet.directory","wallet.overview","quote.save","quote.accept","quote.convert","crm.save","editing.save","portfolio.link","admin.overview","admin.notifications","admin.reports","server.page","server.action","server.api","server.other","server.edge","health.database","account.login","email.send","whatsapp.template","whatsapp.reserve","whatsapp.send","whatsapp.webhook","whatsapp.confirmation","portfolio.upload","portfolio.verify","portfolio.remove","portfolio.media","hero.public-media","conversion.record"] as const;
export const failureCodes=["P1000","P1001","P1002","P1003","P1008","P1017","P2002","P2003","P2024","P2025","P2034","unexpected","timeout","db_unreachable","system","provider_auth","provider_rate","provider_rejected","provider_unavailable","provider_template","delivery_unknown","storage_config"] as const;
const descriptions:Record<string,[string,string]> = {
 P1000:["اتصال قاعدة البيانات مرفوض","راجع إعدادات الاتصال وصلاحياته"],
 P1001:["قاعدة البيانات لا تستجيب","راجع حالة Neon والاتصال"],
 P1002:["مهلة الاتصال انتهت","راجع Neon ومدد الاستجابة"],
 P1003:["قاعدة البيانات المطلوبة غير متاحة","راجع اسم قاعدة البيانات"],
 P1008:["مهلة تنفيذ العملية انتهت","راجع ضغط العمليات والاتصال"],
 P1017:["الاتصال بقاعدة البيانات انقطع","راجع استقرار الاتصال"],
 P2002:["تعارض في قيمة فريدة","راجع تكرار الطلب قبل إعادة المحاولة"],
 P2003:["السجل المرتبط غير صالح","راجع سلامة الربط بين السجلات"],
 P2024:["اتصالات قاعدة البيانات مشغولة","راجع عدد الاتصالات والاستهلاك"],
 P2025:["السجل اتعدل أو اختفى","حدّث الصفحة وراجع الحالة"],
 P2034:["تعارض كتابة متزامنة بعد إعادة المحاولة","راجع الضغط والتزامن"],
 timeout:["انتهت مهلة التشغيل","راجع الاستجابة وسجل الأخطاء"],
 unexpected:["خطأ غير متوقع","راجع سجل Vercel في التوقيت الظاهر"],
 db_unreachable:["تعذر الوصول لقاعدة البيانات","راجع Neon"],
 system:["خطأ في تنفيذ النظام","راجع سجل Vercel"],
 provider_auth:["رفض مزود الخدمة بيانات الاعتماد","راجع صلاحية المفتاح أو رمز الوصول والصلاحيات، بدون نشر القيم"],
 provider_rate:["مزود الخدمة حدّ عدد الطلبات","راجع الحد المسموح والاستهلاك قبل أي إعادة محاولة"],
 provider_rejected:["مزود الخدمة رفض الطلب","راجع الإعدادات والكود الآمن في سجل الخدمة"],
 provider_unavailable:["تعذر الوصول لمزود الخدمة أو لم يستجب","راجع حالة الخدمة والاتصال وسجل التشغيل"],
 provider_template:["قالب واتساب غير معتمد أو غير مطابق","راجع القالب واللغة في Meta قبل الإرسال"],
 delivery_unknown:["نتيجة الإرسال غير مؤكدة","راجع سجل الرسائل والتسليم؛ لا تعِد الإرسال تلقائيًا"],
 storage_config:["تخزين الوسائط غير مهيأ لهذه البيئة","راجع ربط مخزن الوسائط المنفصل دون تغيير الملفات"]
};
export function safeLabels(operation:unknown,code:unknown){
 return {operation: operations.includes(operation as typeof operations[number])?String(operation):"server.other",code: failureCodes.includes(code as typeof failureCodes[number])?String(code):"unexpected"};
}
export function explainIncident(code:string){return Object.prototype.hasOwnProperty.call(descriptions,code)?descriptions[code]:descriptions.unexpected;}
export function incidentHour(now:Date){return new Date(Math.floor(now.getTime()/3600000)*3600000)}




export type IncidentSeverity = "critical" | "error" | "warning";
export const domains = {
 database:"قاعدة البيانات", booking:"الحجوزات", wallet:"الباقات والرصيد", quote:"عروض الأسعار",
 email:"البريد واستعادة الحساب", whatsapp:"واتساب", portfolio:"الوسائط والبورتفوليو",
 admin:"لوحة الإدارة", security:"الحساب والأمان", server:"تشغيل الموقع", conversion:"التحليلات", other:"أخرى"
} as const;
export type IncidentDomain=keyof typeof domains;
export const severityLabels:Record<IncidentSeverity,string>={critical:"حرج",error:"عطل",warning:"تنبيه"};
const dbConnectivity=new Set(["P1000","P1001","P1002","P1003","P1017","P2024","db_unreachable"]);
export function incidentDomain(operation:unknown,code:unknown):IncidentDomain {
 const safe=safeLabels(operation,code);
 if(dbConnectivity.has(safe.code)||safe.operation==="health.database")return "database";
 if(safe.operation==="account.login")return "security";
 if(safe.operation==="hero.public-media")return "server";
 const prefix=safe.operation.split(".")[0];
 return Object.prototype.hasOwnProperty.call(domains,prefix)?prefix as IncidentDomain:"other";
}
export function incidentSeverity(operation:unknown,code:unknown):IncidentSeverity{
 const safe=safeLabels(operation,code);
 if(dbConnectivity.has(safe.code)||safe.operation==="health.database")return "critical";
 if(safe.code==="provider_template"||safe.code==="provider_rate"||safe.code==="P2025")return "warning";
 if(safe.code==="provider_auth"&&["email.send","whatsapp.send","whatsapp.template"].includes(safe.operation))return "critical";
 return "error";
}
export function providerFailureCode(status:unknown,metaCode?:unknown){
 if(metaCode==="190"||metaCode===190||status===401||status===403)return "provider_auth";
 if(status===429)return "provider_rate";
 if(typeof status==="number"&&status>=500)return "provider_unavailable";
 return "provider_rejected";
}
export function isExpectedFrameworkResponse(error:unknown){
 if(!error||typeof error!=="object"||!("digest" in error)||typeof error.digest!=="string")return false;
 return /^NEXT_REDIRECT;|^NEXT_HTTP_ERROR_FALLBACK;(?:401|403|404)$/.test(error.digest);
}
export function routeIncident(context:{routeType?:unknown;routePath?:unknown}){
 // Framework route templates only; never use request.path, parameters or headers.
 const path=typeof context.routePath==="string"?context.routePath:"";
 if(path==="/api/health")return "health.database";
 if(path==="/api/whatsapp/webhook")return "whatsapp.webhook";
 if(path==="/api/conversions")return "conversion.record";
 if(path.startsWith("/hero/media/"))return "hero.public-media";
 if(path.startsWith("/portfolio/"))return "portfolio.media";
 if(path.startsWith("/admin/"))return "admin.overview";
 return context.routeType==="action"?"server.action":context.routeType==="route"?"server.api":"server.page";
}

type CountRow={operation:unknown;code:unknown;hits:number};
export function summarizeIncidents(rows:readonly CountRow[]){
 let hits=0,critical=0,errors=0,warnings=0;
 const grouped:Partial<Record<IncidentDomain,number>>={};
 for(const row of rows){
  const count=Number.isSafeInteger(row.hits)&&row.hits>0?row.hits:0;
  const domain=incidentDomain(row.operation,row.code),severity=incidentSeverity(row.operation,row.code);
  hits+=count;
  if(severity==="critical")critical+=count;else if(severity==="error")errors+=count;else warnings+=count;
  grouped[domain]=(grouped[domain]??0)+count;
 }
 return {hits,critical,errors,warnings,domains:Object.entries(grouped).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]) as [IncidentDomain,number][]};
}
