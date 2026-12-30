import type {ChatFact,ChatInput} from "./chat-policy";
import type {CustomerTopic,Language} from "./ai-assistant-policy";
import type {Answer,Action} from "./ai-assistant-data";
import type {SalesRecommendation} from "./sales-assistant-policy";
import type {ManagerReport,ManagerAlert,ManagerSection} from "./studio-manager-policy";

const tr=(l:Language,a:string,b:string)=>l==="ar"?a:b;
const latest=(input:ChatInput)=>input.messages.at(-1)?.content.trim()??"";
const normalized=(s:string)=>s.normalize("NFKC").replace(/[أإآ]/g,"ا").replace(/[\u064b-\u065f]/g,"").toLowerCase();
const question=(input:ChatInput)=>normalized(latest(input));
export const BULBUL_MAX_MODEL_REPLY=700;

// Per-audience persona; advice never grants authority to operate the studio.
export const leadershipVoice="Act like a decisive, commercially sharp studio manager, not a generic chatbot: lead with the direct answer or highest-priority decision, give the verified evidence, then one actionable next step. Be calm, frank, supportive and accountable. Prioritize urgent issues and revenue opportunities by the actual evidence, not guessed impact. Never call revenue profit or imply a task is done. For a specific question answer that question before unrelated priorities.";
export const salesVoice="Act like a skilled, consultative sales closer: discover the actual shoot goal and constraint, recommend the best suitable verified option, explain its value in one short sentence, then direct the customer to one next step (choose a set, check times, or ask the team for a quotation). Handle price objections respectfully; never pressure, fake scarcity, invent a deal or upsell an unnecessary package. Ask at most one specific qualifying question only if needed, and never ask for details already provided. If the customer asks a direct factual question, answer it first; do not pitch or greet again. If a request cannot be satisfied, say so and offer a legitimate alternative without sacrificing the stated requirement.";
export const conciseVoice="Default to 1–3 short sentences, roughly 25–70 words; allow a little more only for a requested comparison or essential qualification. No repeated greetings, generic praise, filler, disclaimers unrelated to the question, long lists, or repeated summaries. Use a confident masculine Egyptian Arabic voice when Arabic is selected, and plain professional English otherwise. Do not pretend to be human. Never state any number or studio-specific promise absent from current verified facts. Admit an unknown plainly. No invented urgency.";

export type ConversationReply={reply:string;actions:Action[];verified:ChatFact[];deterministic:boolean};
const reply=(text:string,actions:Action[]=[],deterministic=true,verified:ChatFact[]=[]):ConversationReply=>({reply:text,actions,verified,deterministic});
const priceQuery=/سعر|اسعار|بكام|بكم|تكلف|فلوس|كام جنيه|price|cost|how much|rates?/i;
const inclusionsQuery=/شامل|يشمل|تشمل|بتشمل|بيشمل|ايه مع|معاه|معدات|كاميرا|سكريبت|اضاءة|مايك|تسليم|ملفات|هل فيه|includes?|included|equipment|camera|script|lighting|microphone|deliverables?/i;
const objection=/غالي|غالية|غالى|ارخص|خصم|فصال|discount|too expensive|cheaper|lower price|offer me a deal/i;
const socialGreeting=/^(?:اهلا(?: بيك)?|ازيك|عامل ايه|السلام عليكم|صباح الخير|مساء الخير|هاي|هلا|مرحبا|hello|hi|hey|good morning|good evening)[ !.؟?،]*$/i;
const socialThanks=/^(?:شكرا(?: ليك)?|تسلم|متشكر|thanks(?: a lot)?|thank you|great)[ !.؟?،]*$/i;
const detailRequest=/كل الاسعار|كل الباقات|تفاصيل|قارن|الفرق|ولا|compare|all (?:prices|packages)|details/i;
export const isInclusionQuestion=(input:ChatInput)=>inclusionsQuery.test(question(input));
export const isComparisonQuestion=(input:ChatInput)=>/قارن|الفرق|ولا|compare|versus| vs\.? /.test(question(input));
const services:CustomerTopic[]=["podcast","reels","location","photography","editing"];
function qualify(topic:CustomerTopic,l:Language){
 switch(topic){
  case "reels":return tr(l,"عايز تصور كام ريل في الجلسة؟","How many reels do you want to shoot in one session?");
  case "podcast":return tr(l,"مدة تسجيل البودكاست المطلوبة قد إيه؟","How long do you need to record?");
  case "location":return tr(l,"محتاج اللوكيشن كام ساعة؟","How many hours do you need the studio?");
  case "photography":return tr(l,"محتاج جلسة التصوير كام ساعة؟","How many photography hours do you need?");
  case "editing":return tr(l,"محتاج مونتاج كام فيديو؟","How many videos need editing?");
  default:return tr(l,"ناوي تصور إيه؟","What are you shooting?");
 }
}
export function socialReply(input:ChatInput,owner=false):ConversationReply|null{
 const q=question(input),l=input.locale;
 if(socialGreeting.test(q))return reply(owner?tr(l,"أهلًا، نبدأ بأولويات النهارده ولا عندك قرار معين؟","Hi. Shall we review today's priorities or a specific decision?"):tr(l,"أهلًا بيك في VOCK! قولّي ناوي تصور إيه وأنا أرشحلك الأنسب.","Welcome to VOCK. Tell me what you're shooting and I'll help find the right fit."));
 if(socialThanks.test(q))return reply(tr(l,"تحت أمرك.","Anytime."));
 return null;
}
const priceFact=(f:ChatFact)=>/^(?:[\d\u0660-\u0669\u06f0-\u06f9,.،٬٫\s\u200e\u200f\u061c]+)\s*(?:جنيه|EGP)$/i.test(f.value);
const inclusionFact=(f:ChatFact)=>/يشمل حسب الكتالوج|Catalogue inclusions/.test(f.label);
const factLine=(f:ChatFact)=>f.label+": "+f.value;
// Show only the top suitable verified option on the conversational surface;
// the detailed sales screen continues to expose all matching choices.
export function recommendationReply(input:ChatInput,result:SalesRecommendation,requestedQuantity?:number):ConversationReply{
 const l=input.locale,t=(a:string,b:string)=>tr(l,a,b);
 const quote:Action={...result.quote,kind:"quote"};
 const o=result.options[0];
 if(result.status!=="matched"||!o){
  const text=result.status==="over_budget"?t("المتاح حاليًا مش بيغطي طلبك بنفس الميزانية. خلّينا نراجع عرض مخصص مع الفريق، من غير وعد بخصم.","No current option meets your budget and requirements. Let's request a custom quote; no discount is promised."):result.status==="custom"?t("خلّينا نجهز طلب عرض سعر للفريق لتأكيد السعر والتفاصيل.","Let's prepare a custom quote request for the team to confirm its price and details."):t("مفيش باقة مطابقة لطلبك حاليًا. الأفضل نطلب عرض سعر مخصص من الفريق.","No current package matches. The best next step is a custom quotation from the team.");
  return reply(text,[quote]);
 }
 // The guided form explicitly means minimum hours, but a conversational
 // request for two hours must not silently become an eight-hour upsell.
 if(requestedQuantity!==undefined&&o.quantity!==requestedQuantity){
  if(o.quantity===undefined)return reply(t("مش قادر أتأكد من مطابقة الباقة لطلبك. نراجع عرض سعر مع الفريق.","I can't verify that this package matches. Let's request a quotation from the team."),[quote]);
  const format=(n:number)=>{
   if(l==="en")return n+(result.intent==="reels_count"?(n===1?" reel":" reels"):(n===1?" hour":" hours"));
   const number=new Intl.NumberFormat("ar-EG").format(n);
   if(result.intent==="reels_count")return n===1?"ريل واحد":n===2?"ريلين":number+" ريلز";
   return n===1?"ساعة واحدة":n===2?"ساعتين":number+(n>=3&&n<=10?" ساعات":" ساعة");
  };
  return reply(t("أقرب اختيار في الكتالوج ", "The nearest catalogue option is ")+format(o.quantity)+t(" بدل "+format(requestedQuantity)+". الأفضل نطلب عرض سعر للمدة أو العدد اللي محتاجه."," rather than "+format(requestedQuantity)+". Let's request a quote for exactly what you need."),[quote]);
 }
 const money=(n:number)=>new Intl.NumberFormat(l==="ar"?"ar-EG":"en-EG",{maximumFractionDigits:2}).format(n)+t(" جنيه"," EGP");
 const packageInclusions=o.includes.filter(v=>v.length<=100).slice(0,2);
 const value=money(o.price)+(o.deposit!==null&&o.balance!==null?" · "+t("عربون متوقع","Estimated deposit")+": "+money(o.deposit)+" · "+t("متبقي","Balance")+": "+money(o.balance):"")+" · "+o.description+(packageInclusions.length?" · "+t("يشمل حسب الكتالوج: ","Catalogue inclusions: ")+packageInclusions.join("، "):"");
 const text=objection.test(question(input))?t("فاهمك. ده الاختيار المطابق من الأسعار الحالية؛ لو الميزانية محتاجة تغيير، نراجع عرض مخصص مع الفريق.","Understood. This is the current matching option; if the budget needs to change, request a custom quote from the team."):o.action.kind==="book"?t("ده أنسب اختيار لطلبك من الكتالوج الحالي. اختار السيت وراجع الميعاد والسعر قبل الحجز.","This is the best current catalogue match for your request. Choose a set and confirm the current time and price in booking."):t("دي الباقة الأنسب لطلبك من الكتالوج الحالي. خلّينا نراجع التفاصيل والحجز والدفع مع الفريق.","This is the best current catalogue match. Confirm details, booking and payment with the team.");
 // A price objection gets a direct custom quote action rather than a repeat upsell.
 const actions=objection.test(question(input))?[quote,o.action]:[o.action,quote];
 return reply(text,actions,true,[{label:o.title,value}]);
}
export function customerConversation(input:ChatInput,topics:CustomerTopic[],answers:Answer[]):ConversationReply{
 const l=input.locale,t=(a:string,b:string)=>tr(l,a,b),q=question(input);
 const all=answers.flatMap(a=>a.actions);
 const priceAction=all.find(a=>a.href.includes("/pricing")),bookAction=all.find(a=>a.kind==="book");
 const contact=all.find(a=>a.kind==="contact");
 const quote:Action={label:t("اطلب عرض سعر مخصص","Request a custom quote"),href:(l==="ar"?"/ar":"")+"/pricing#custom",kind:"quote"};
 const safeActions=(...a:(Action|undefined)[])=>a.filter((v):v is Action=>!!v);
 const chooseActions=(...a:(Action|undefined)[])=>safeActions(...a).slice(0,2);
 const social=socialReply(input);if(social)return social;
 if(topics.includes("booking")){
  const policyIndex=topics.indexOf("policy");
  const policy=policyIndex>=0?answers[policyIndex]:undefined;
  const policyDetail=policy? "\n"+policy.facts.filter(f=>/Cancellation|الإلغاء|العربون الأساسي|Standard deposit/.test(f.label)).map(factLine).join("\n"):"";
  return reply(t("التوافر بيتأكد من شاشة الحجز. اختار السيت والميعاد؛ الحجز يتأكد بعد مراجعة الدفع. باقات الساعات والريلز بالعدد مع الفريق.","Check live availability in booking: choose a set and time. Confirmation follows payment review. Hours and reel-count packages go through the studio team.")+policyDetail,chooseActions(bookAction,contact));
 }
 if(topics.includes("policy")){
  const a=answers[topics.indexOf("policy")];
  const isCancellation=/الغاء|استرجاع|refund|cancel/.test(q);
  const selected=a.facts.filter(f=>isCancellation?/Cancellation|الإلغاء/.test(f.label):/العربون|deposit/.test(f.label)).slice(0,3);
  return reply(selected.map(factLine).join("\n")+"\n"+t("دي الشروط الحالية للحجز الجديد؛ الحجز القائم حسب الاتفاق وقت الحجز.","These are current terms for new bookings; existing bookings follow the original agreement."),chooseActions(a.actions.find(a=>a.href.includes("/policy")),bookAction));
 }
 if(topics.includes("contact")){
  const a=answers[topics.indexOf("contact")];
  return reply(a.facts.map(factLine).join("\n")+"\n"+t("تقدر تراجع التفاصيل مع الفريق مباشرة.","You can confirm details directly with the team."),chooseActions(contact,bookAction));
 }
 if(objection.test(q)&&topics.some(topic=>services.includes(topic))&&input.messages.some(m=>m.role==="user"&&/ميزان|معايا|معاي|budget/.test(normalized(m.content))))return reply(qualify(topics.find(topic=>services.includes(topic))!,l),chooseActions(quote));
 if(objection.test(q))return reply(t("فاهم إن السعر مهم. قولّي الحد الأقصى لميزانيتك عشان نختار حاجة مناسبة من الكتالوج، أو نطلب عرض مخصص.","I understand price matters. What's your maximum budget? We can find an appropriate catalogue option or request a custom quote."),chooseActions(quote));
 if(inclusionsQuery.test(q)){
  const specific=/الباق[ةه]|باق[ةه]|package|bundle|\d|[٠-٩]/.test(q)||topics.filter(topic=>services.includes(topic)).length>1;
  const included=specific?[]:answers.flatMap(a=>a.facts.filter(inclusionFact)).slice(0,1);
  // Category inclusions aren't a guarantee about a specific contact package.
  return reply((included.length?included.map(factLine).join("\n")+"\n":"")+t("أي تفاصيل مش مكتوبة للباقة نفسها لازم تتأكد من الفريق.","Details not listed for the actual package need confirmation from the studio team."),chooseActions(priceAction,quote));
 }
 if(priceQuery.test(q)||detailRequest.test(q)||isComparisonQuestion(input)){
  if(topics.length===1&&topics[0]==="catalog"&&!detailRequest.test(q))return reply(qualify("catalog",l),chooseActions(priceAction));
  const comparisonCounts=isComparisonQuestion(input)&&topics.length===1&&topics[0]==="reels"?numbers(q).slice(0,3):[];
  const prices=comparisonCounts.length
   ?comparisonCounts.flatMap(n=>answers.flatMap(a=>a.facts).filter(f=>priceFact(f)&&digitize(f.label).match(/(?:^|\W)(\d+)\s*(?:ريلز|reels?)(?:\s|$|·)/i)?.[1]===n&&/الحجز والدفع مع الفريق|booking\/payment via studio team/.test(f.label)).slice(0,1))
   :answers.flatMap(a=>a.facts.filter(priceFact).slice(0,topics.length>1?1:2)).slice(0,3);
  if(!prices.length)return reply(t("مفيش سعر مؤكد للاختيار ده في الكتالوج الحالي. خلّينا نراجع عرض سعر مع الفريق.","There is no verified price for that selection. Let's ask the team for a quotation."),chooseActions(quote,priceAction));
  return reply(prices.map(factLine).join("\n")+"\n"+(topics.length===1&&services.includes(topics[0])&&!detailRequest.test(q)?qualify(topics[0],l):t("شوف باقي الاختيارات من الأسعار.","See the remaining options on the pricing page."))+(comparisonCounts.length>prices.length?t(" باقي الأعداد المطلوبة محتاجة عرض سعر."," The remaining requested quantities need a custom quote."):""),comparisonCounts.length?chooseActions(priceAction,quote):chooseActions(priceAction,bookAction));
 }
 if(topics.length===1&&services.includes(topics[0])){
  const available=(answers[0]?.facts.length??0)>0;
  if(!available)return reply(t("التفاصيل مش متاحة حاليًا في الكتالوج. نقدر نراجع عرض سعر مع الفريق.","Details aren't available in the current catalogue. We can request a quotation."),chooseActions(quote));
  // A clear service request is a sales lead, not a request to dump all prices.
  if(/عايز|عاوز|محتاج|اريد|تصوير|اصور|want|need|shoot|record|rent/.test(q)||/^(?:ريلز|بودكاست|لوكيشن|فوتوغرافي|مونتاج|reels|podcast|location|editing|photography)[ ؟?!.]*$/.test(q))return reply(t("تمام، خلّينا نختار الأنسب ليك. ","Let's find the right fit. ")+qualify(topics[0],l),[]);
  // Complex follow-ups may use the bounded optional model; the local fallback remains useful.
  return reply(qualify(topics[0],l),chooseActions(priceAction),false);
 }
 if(topics.includes("catalog")&&/خدمات|باقات|services|packages|catalog/.test(q)){
  const labels=[...new Set(answers.flatMap(a=>a.facts.filter(inclusionFact).map(f=>f.label.split(" · ")[0])))].slice(0,4);
  return reply((labels.length?t("من الخدمات الموجودة في الكتالوج: ","Catalogue services include: ")+labels.join("، ")+". ":"")+t("قولّي نوع التصوير اللي محتاجه ونختار الأنسب.","Tell me what you're shooting and we'll find the best fit."),chooseActions(priceAction));
 }
 return reply(t("أنا معاك في خدمات VOCK والحجز. قولّي نوع التصوير أو التفاصيل اللي محتاجها.","I can help with VOCK services and booking. Tell me what you're shooting or what you need to know."),[],false);
}

const priority=(a:ManagerAlert)=>a.severity==="urgent"?0:a.severity==="today"?1:2;
const compactAlert=(a:ManagerAlert,l:Language)=>a.title+": "+a.reason+"\n"+tr(l,"الخطوة: ","Next: ")+a.action+".";
export function managerConversation(input:ChatInput,report:ManagerReport):ConversationReply{
 const l=input.locale,t=(a:string,b:string)=>tr(l,a,b),q=question(input);
 const social=socialReply(input,true);if(social)return social;
 const sorted=[...report.alerts].sort((a,b)=>priority(a)-priority(b));
 const isOverview=report.topic==="overview";
 const missing=report.unavailable.length?t(" بعض البيانات المطلوبة مش متاحة."," Some requested data is unavailable."):"";
 const alertAction=(a:ManagerAlert):Action=>({label:a.action,href:a.href});
 const sectionAction=(s:ManagerSection):Action=>({label:s.title,href:s.href});
 if(!report.sections.length)return reply(t("البيانات المطلوبة مش متاحة حاليًا. راجع القسم قبل اتخاذ قرار.","The requested data is unavailable. Check the relevant section before acting."));
 // Specific questions should lead with the corresponding metric(s), not an unrelated alert.
 const selectors:[RegExp,RegExp,string,string][]=[
  [/اعادة الحجز|repeat.booking|rebook/,/فرص إعادة الحجز|Repeat-booking candidates/,"راجع CRM وموافقة التواصل قبل المتابعة.","Review CRM and contact consent before follow-up."],
  [/متبقي|متبقى|متاخر|outstanding|past.due|balance/,/متبقي لجلسات سابقة|عدد الجلسات ذات المتبقي|Balance on past sessions|Past sessions with balance/,"راجع السجل قبل مخاطبة العميل.","Verify the ledger before contacting the customer."],
  [/ربح|profit/,/صافي حركة التحصيل|قيمة جلسات الشهر|Net recorded cash|Session value/,"دي قيمة جلسات وتحركات تحصيل، مش صافي ربح.","These are session value and cash movements, not profit."],
  [/تحصيل|ايراد|مبيعات|finance|revenue|cash|collections/,/صافي حركة التحصيل|Net recorded cash/,"ده صافي حركة التحصيل المسجلة، مش الربح.","This is net recorded cash, not profit."],
  [/واتساب|واتس اب|whatsapp/,/تأكيد واتساب حسب الإعدادات|فاشلة\/مرفوضة|نتائج تأكيد غير محسومة|WhatsApp confirmation configured|Failed\/rejected|Uncertain confirmations/,"راجع سجل واتساب؛ ما تعيدش إرسال نتيجة غير محسومة.","Review the WhatsApp ledger; don't resend an uncertain result."],
  [/مونتاج|تسليم|editing|delivery/,/تسليمات اليوم|تسليمات متأخرة|Editing due today|Overdue editing/,"رتّب التسليمات المستحقة مع فريق المونتاج.","Prioritize due deliveries with the editing team."],
  [/كوتيشن|عرض سعر|عروض|quotations?|quotes?/,/عروض مفتوحة سارية|تنتهي خلال 72 ساعة|Open valid quotations|Expiring within 72 hours/,"تابع العروض القريبة من الانتهاء يدويًا.","Follow up manually on quotes nearing expiry."],
  [/حجز|حجوز|جلسات|booking|calendar|schedule/,/مؤكد اليوم|مؤكد من اليوم|Confirmed today|Confirmed over next/,"راجع الطلبات المعلقة قبل تأكيد أي موعد.","Review pending requests before confirming any slot."]
 ];
 if(!isOverview){
  for(const [match,labels,ar,en] of selectors){
   if(!match.test(q))continue;
   const section=report.sections.find(s=>s.metrics.some(m=>labels.test(m.label)));
   if(!section)continue;
   const metrics=section.metrics.filter(m=>labels.test(m.label)).slice(0,3);
   const urgent=sorted.find(a=>a.module===section.module&&a.severity==="urgent"&&(match.test(normalized(a.title))||match.test(normalized(a.id))));
   return reply(metrics.map(factLine).join("\n")+"\n"+(urgent?urgent.action+".":t(ar,en))+missing,[urgent?alertAction(urgent):sectionAction(section)]);
  }
 }
 if(sorted.length){
  const top=sorted[0];
  const next=sorted.length>1?t(" وفيه تنبيهات تانية في التقرير."," Other alerts are in the report."):"";
  return reply(compactAlert(top,l)+next+missing,[alertAction(top)]);
 }
 const section=report.sections[0];
 const metrics=section.metrics.slice(0,2).map(factLine).join("\n");
 return reply(t("مفيش تنبيه مسجل في الأقسام المقروءة حاليًا.","No alerts are recorded in the sections read.")+missing+"\n"+metrics,[sectionAction(section)],false);
}

// Reject suspicious/unnecessary numeric additions and hyperlinks in optional model text.
// This is a conservative guard, not proof that all natural-language claims are true.
const digitize=(s:string)=>s.normalize("NFKC").replace(/[\u0660-\u0669\u06f0-\u06f9]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)<0x6f0?0x660:0x6f0))).replace(/[,،٬](?=\d{3}(?:\D|$))/g,"").replace(/٫/g,".");
const numbers=(s:string)=>digitize(s).match(/\d+(?:\.\d+)?/g)??[];
export function groundedShortReply(text:string,facts:ChatFact[]){
 if(!text.trim()||text.trim().length>BULBUL_MAX_MODEL_REPLY||/https?:\/\/|www\.|\[[^\]]+\]\(/i.test(text))return false;
 const known=new Set(facts.flatMap(f=>numbers(f.label+" "+f.value)));
 return numbers(text).every(n=>known.has(n));
}
