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
              ? "بيانات الحجز متخزنة في قاعدة بيانات خاصة، ولا نبيعها ولا نشاركها مع أي جهة تالتة لأغراض تسويقية. نقيّد الوصول داخل VOCK بالفريق المخوّل، وقد يعالج مقدمو الخدمات البيانات اللازمة لتشغيل الموقع وإتمام الحجز والتواصل، بما في ذلك منصة واتساب الموضحة أدناه."
              : "Booking data is stored in a private database. We do not sell it or share it with third parties for marketing. We restrict internal access to authorized VOCK staff, and service providers may process data needed to host the site, manage bookings and communicate with you, including the WhatsApp platform described below."}
          </p>
        </div>
        <div>
          <h2 className="mb-2 font-semibold text-neutral-50">{isAr ? "التواصل عبر واتساب" : "WhatsApp communication"}</h2>
          <p>
            {isAr
              ? "عند تفعيل الإرسال التلقائي، نستخدم منصة واتساب للأعمال (WhatsApp Cloud API) التابعة لشركة Meta لإرسال تأكيد الحجز وملخص الفاتورة فقط لمن وافق على استلامه. لإتمام الإرسال تُعالج عبر المنصة بيانات رقم الهاتف والاسم ورقم الحجز وتفاصيل الخدمة والمكان والموعد والمدة ومبالغ الفاتورة والعربون والمدفوع والمتبقي. نحتفظ بسجل الموافقة ومعرّف الرسالة وحالة إرسالها وتسليمها أو قراءتها لإدارة الحجز ومتابعة الإرسال. لا تستخدم هذه الموافقة لإرسال إعلانات."
              : "When automated messaging is enabled, we use Meta's WhatsApp Business Platform (WhatsApp Cloud API) to send booking confirmations and invoice summaries only to customers who agree to receive them. To deliver the message, the platform processes the phone number, name, booking reference, service, location, appointment, duration, and invoice, deposit, paid and remaining amounts. We keep a record of consent, the message identifier and sending, delivery or read status to manage the booking and track delivery. This consent is not used for advertising."}
          </p>
          <p className="mt-3">
            {isAr
              ? "الموافقة اختيارية ولا تؤثر على تأكيد الحجز. لإيقاف رسائل الموقع عبر واتساب، أرسل رسالة نصية تحتوي فقط على إيقاف الرسائل أو STOP إلى رقمنا أدناه، أو اطلب ذلك من فريقنا. نحتفظ برقمك في سجل عدم الإرسال حتى نحترم طلبك. لا نستورد سجل محادثات واتساب السابق إلى الموقع، ولا نخزن نصوص المحادثات العادية الواردة عبر هذا الربط."
              : "Consent is optional and does not affect booking confirmation. To stop WhatsApp messages from the website, send a text containing only STOP or إيقاف الرسائل to our number below, or ask our team. We retain your number on a suppression list to respect your request. This integration does not import prior WhatsApp chat history or store the text of ordinary incoming chats on the website."}
          </p>
        </div>
        <div>
          <h2 className="mb-2 font-semibold text-neutral-50">{isAr ? "طلبات الوصول إلى البيانات أو تصحيحها أو حذفها" : "Data access, correction and deletion requests"}</h2>
          <p>
            {isAr
              ? "يمكنك التواصل مع فريق VOCK عبر رقم واتساب الموضح أدناه لطلب الوصول إلى بياناتك أو تصحيحها أو حذفها. يرجى توضيح الطلب ورقم الحجز إن وجد؛ وقد نحتاج للتحقق من هويتك قبل اتخاذ إجراء. نراجع كل طلب مع مراعاة البيانات اللازمة لاستكمال الحجز أو معالجة المدفوعات والالتزامات القانونية والأمنية وحفظ طلبات إيقاف الرسائل. هذا الطلب لا يحذف تلقائيًا البيانات التي يحتفظ بها واتساب أو Meta بصورة مستقلة."
              : "You can contact the VOCK team at the WhatsApp number below to request access to, correction of, or deletion of your personal data. Describe your request and include your booking reference if applicable; we may need to verify your identity before acting. We review requests while taking into account data needed for booking completion, payment processing, legal and security obligations, and suppression of future messages. A request does not automatically delete data held independently by WhatsApp or Meta."}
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
