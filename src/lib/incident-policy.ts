export const operations=["booking.create","booking.proof","booking.confirm","booking.edit","booking.cancel","booking.archive","booking.manual","booking.payment","booking.wallet","wallet.sale","wallet.quote","wallet.manage","wallet.lookup","wallet.report","wallet.history","wallet.reminder","wallet.code","wallet.directory","wallet.overview","quote.save","quote.accept","quote.convert","crm.save","editing.save","portfolio.link","admin.overview","admin.notifications","admin.reports","server.page","server.action","server.api","server.other"] as const;
export const failureCodes=["P1000","P1001","P1002","P1003","P1008","P1017","P2002","P2003","P2024","P2025","P2034","unexpected","timeout","db_unreachable","system"] as const;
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
 system:["خطأ في تنفيذ النظام","راجع سجل Vercel"]
};
export function safeLabels(operation:unknown,code:unknown){
 return {operation: operations.includes(operation as typeof operations[number])?String(operation):"server.other",code: failureCodes.includes(code as typeof failureCodes[number])?String(code):"unexpected"};
}
export function explainIncident(code:string){return descriptions[code]??descriptions.unexpected;}
export function incidentHour(now:Date){return new Date(Math.floor(now.getTime()/3600000)*3600000)}


