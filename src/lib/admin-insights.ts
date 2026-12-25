// Pure helpers shared by the operations report and its tests.
export const REPORT_PERIODS=[7,30,90] as const;
export type ReportPeriod=typeof REPORT_PERIODS[number];
export function reportWindow(today:string,days:ReportPeriod){
 const end=new Date(today+"T00:00:00.000Z"); // completed Cairo calendar days, excluding today
 const start=new Date(end.getTime()-days*86400000);
 return {start:start.toISOString().slice(0,10),end:end.toISOString().slice(0,10)};
}
export function ratio(n:number,d:number){return d>0?Math.round(1000*n/d)/10:null;}
export function netCents(entries:{kind:string;amountCents:number}[]){
 return entries.reduce((sum,e)=>sum+(e.kind==="payment"?e.amountCents:e.kind==="refund"?-e.amountCents:0),0);
}
export function balanceCents(price:number,net:number){return Math.max(0,Math.round(price*100)-net)}
export function eventName(event:string,ar:boolean){
 const names:Record<string,[string,string]>={
 "wallet.offer_created":["إضافة باقة داخلية","Created internal hours offer"],"wallet.offer_updated":["تحديث إتاحة باقة داخلية","Updated internal hours offer"],"wallet.sold":["بيع رصيد ساعات","Sold hours wallet"],"wallet.renewed":["تجديد رصيد ساعات","Renewed hours wallet"],"wallet.code_issued":["إصدار كود رصيد","Issued wallet code"],
 "booking.confirmed":["تأكيد حجز","Confirmed booking"],"booking.created_manual":["إنشاء حجز يدوي","Created manual booking"],
 "booking.rescheduled":["تعديل موعد","Rescheduled booking"],"booking.cancelled":["إلغاء حجز","Cancelled booking"],
 "booking.archived":["أرشفة حجز ملغي","Archived cancelled booking"],"booking.unarchived":["استعادة حجز ملغي للقائمة","Restored cancelled booking to list"],
 "booking.hours_redeemed":["حجز من رصيد الساعات","Redeemed hours"],"booking.from_quote":["تحويل عرض لحجز","Converted quote"],
 "booking.payment_recorded":["تسجيل دفعة","Recorded payment"],"booking.refund_recorded":["تسجيل استرداد","Recorded refund"],
 "booking.cancellation_policy_updated":["تعديل سياسة الإلغاء","Updated cancellation policy"],"pricing.deposit_policy_updated":["تعديل سياسة العربون","Updated deposit policy"],
 "editing.received":["استلام ملفات","Received files"],"editing.editing":["بدء المونتاج","Editing"],"editing.review":["مراجعة العميل","Client review"],"editing.changes":["تعديلات المونتاج","Editing changes"],"editing.delivered":["تسليم المونتاج","Delivered edit"],
 "crm.client_updated":["تحديث ملف عميل","Updated client profile"],"quotation.created":["إنشاء عرض سعر","Created quotation"],"quotation.updated":["تعديل مسودة عرض","Updated draft"],"quotation.sent":["إصدار عرض سعر","Issued quotation"],"quotation.cancelled":["إلغاء عرض سعر","Cancelled quotation"],
 "website.project_linked":["تحديث ربط عمل بالسيت","Updated project link"],"website.showcase_updated":["تحديث محتوى الكواليس أو التقييمات","Updated showcase"],
 "session.revoked_all":["إنهاء جميع الجلسات","Signed out all devices"],"team.member_added":["إضافة عضو فريق","Added team member"],"team.member_removed":["إزالة عضو فريق","Removed team member"],"team.permission_updated":["تعديل صلاحيات","Updated team permissions"],
 };
 return names[event]?.[ar?0:1]??event;
}


