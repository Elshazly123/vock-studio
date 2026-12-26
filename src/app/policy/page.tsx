import {prisma} from "@/lib/prisma";
import {currentCancellationHours} from "@/lib/cancellation-policy";
import { cancellationPolicy } from "@/lib/types";
import { getContactSettings } from "@/lib/settings";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import {publicMetadata} from "@/lib/seo";
import {ConversionPreferences} from "@/components/ConversionTracker";

export async function generateMetadata() {
  const locale = await getLocale();
  return publicMetadata("/policy",t(locale).policy_title,locale==="ar"?"تعرف على سياسة الخصوصية واستخدام البيانات والحجز والعربون والإلغاء في VOCK Studio.":"Read the VOCK Studio privacy, booking, deposit and cancellation policies.",locale);
}

export default async function PolicyPage() {
  const [settings,hours] = await Promise.all([getContactSettings(),currentCancellationHours(prisma)]);
  const locale = await getLocale();
  const s = t(locale);
  const isAr = locale === "ar";

  return (
    <section className="mx-auto max-w-2xl px-5 py-16">
      <p className="font-mono text-[11px] uppercase tracking-widest text-orange-500">VOCK</p>
      <h1 className="mt-2 font-black tracking-tight text-3xl text-neutral-50">{s.policy_title}</h1>
      <p className="mt-2 text-xs text-neutral-500">{isAr ? "آخر تحديث: ديسمبر 2026" : "Last updated: December 2026"}</p>

      <div className="mt-8 space-y-8 text-sm leading-relaxed text-neutral-300">
        <div>
          <h2 className="mb-2 font-semibold text-neutral-50">{isAr ? "البيانات اللي بناخدها منك" : "What data we collect"}</h2>
          <p>
            {isAr
              ? "وقت ما تعمل حجز، بناخد الاسم بالكامل، رقم الموبايل، والإيميل، وصورة إثبات تحويل الديبوزيت، وأي ملاحظات تكتبها اختياريًا عن الجلسة. بنستخدم البيانات دي لإدارة الحجز والمدفوعات ومتابعة التنفيذ والتسليم والتواصل معاك بخصوص الطلب."
              : "When you make a booking, we collect your full name, phone number, email, a proof-of-transfer screenshot, and any optional notes about the session. This data is used to manage your booking, payments, production, delivery and related communication."}
          </p>
        </div>
        <div>
          <h2 className="mb-2 font-semibold text-neutral-50">{isAr?"قياس أداء الموقع (اختياري)":"Optional website analytics"}</h2>
          <p>{isAr?"بموافقتك فقط نستخدم معرّف جلسة عشوائي ومصدر زيارة وقناة وصول وفئة صفحة الدخول (تصنيفات عامة فقط) وأحداث فتح البورتفوليو والخدمات والحجز، واختيار الباقة وطلب تشغيل الفيديو والضغط على واتساب والاهتمام بعرض سعر وحالة إرسال الإيصال وفتح مساعد الاستوديو واستلام نتيجة الترشيح والنقر على الحجز أو التواصل أو عرض سعر. لا نخزن نص السؤال أو الميزانية في التحليلات. نربط الحجز الناجح بمعرّف الجلسة لقياس التأكيد، دون نسخ الاسم أو رقم الهاتف أو البريد أو عنوان الصفحة الكامل أو معرّفات الإعلانات للتحليلات. لا نرسل البيانات لأدوات تتبع إعلانية خارجية. التقارير لآخر 90 يومًا مع تنظيف دوري محدود عند تسجيل الزيارات. يمكنك إيقاف القياس مستقبلًا من هنا.":"Only with your permission, we record a random session ID, coarse traffic source, channel and entry-page category, and activity including service, portfolio and booking visits, package selections, video and WhatsApp clicks, quotation interest, receipt submission status, assistant visits, guided results and clicks to booking, team contact or quotation. Question text and budget are not retained in analytics. Successful bookings are linked to the session to measure confirmation, without copying names, phone numbers, emails, advertising click IDs or full URLs into analytics. No external advertising trackers. Reports cover the last 90 days with bounded cleanup during visit recording. You can stop future measurement here."}</p>
          <ConversionPreferences locale={locale}/>
        </div>
        <div>
          <h2 className="mb-2 font-semibold text-neutral-50">{isAr ? "إزاي بنحافظ على بياناتك" : "How we protect your data"}</h2>
          <p>
            {isAr
              ? "بياناتك متخزنة في قاعدة بيانات خاصة بينا، ومش بنبيعها ولا بنشاركها مع أي جهة تالتة لأغراض تسويقية. بيوصلها بس فريق VOCK المسؤول عن الحجوزات."
              : "Your data is stored in our private database. We don't sell or share it with third parties for marketing. Only the VOCK team responsible for bookings can access it."}
          </p>
        </div>
        <div>
          <h2 className="mb-2 font-semibold text-neutral-50">{isAr ? "الديبوزيت والدفع" : "Deposit & payment"}</h2>
          <p>
            {isAr
              ? "تأكيد الحجز بيتطلب دفع ديبوزيت عن طريق تحويل فودافون كاش أو InstaPay، مع إرفاق صورة إثبات التحويل. الديبوزيت بيتراجع من فريقنا يدويًا وبيتأكد الحجز بعد التأكد من وصول التحويل."
              : "Confirming a booking requires a deposit via Vodafone Cash or InstaPay transfer, with a proof-of-transfer screenshot. Our team reviews the transfer manually and confirms the booking once verified."}
          </p>
        </div>
        <div>
          <h2 className="mb-2 font-semibold text-neutral-50">{isAr ? "سياسة الإلغاء والاسترداد" : "Cancellation & refund policy"}</h2>
          <p>{cancellationPolicy(locale,hours)}</p>
          <p className="mt-2">{isAr?"هذه السياسة الحالية للحجوزات الجديدة؛ الحجوزات القائمة تخضع للشروط المتفق عليها عند الحجز.":"These are current terms for new bookings; existing bookings follow the terms agreed at booking."}</p>
        </div>
        <div>
          <h2 className="mb-2 font-semibold text-neutral-50">{isAr ? "تواصل معنا" : "Contact us"}</h2>
          <p>
            {isAr ? "لو عندك أي سؤال عن البيانات بتاعتك أو الحجز، تواصل معنا على واتساب" : "If you have any questions about your data or booking, reach us on WhatsApp"}{" "}
            <span dir="ltr" className="text-orange-400">{settings.whatsappNumber}</span>
            {isAr ? "، أو زورنا في " : ", or visit us at "}
            {settings.address}.
          </p>
        </div>
      </div>
    </section>
  );
}
