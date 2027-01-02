import {biography} from "./bulbul-profile";
import {sceneAdvice} from "./bulbul-advice";
import {creativeExample,competitor,uncertainTurn} from "./bulbul-conversation";
import type {ChatFact,ChatInput} from "./chat-policy";
import type {CustomerTopic,Language} from "./ai-assistant-policy";
import type {Answer,Action} from "./ai-assistant-data";
import type {SalesRecommendation} from "./sales-assistant-policy";
import type {ManagerReport,ManagerAlert,ManagerSection} from "./studio-manager-policy";
import {requiresProof,isClosingRequest,isAvailabilityQuestion,budgetFromTurn,salesRequirements,type SalesRequirements} from "./bulbul-sales-context";
import {socialIntent,currentSocialIntent,isIdentityIntent,asksForAnalysis,lastUserText,normalizeTurn,explicitlyOutsideStudio,followsPriorScope,hasCustomerBusinessSignal} from "./bulbul-conversation";

const tr=(l:Language,a:string,b:string)=>l==="ar"?a:b;
const latest=(input:ChatInput)=>input.messages.at(-1)?.content.trim()??"";
const normalized=(s:string)=>s.normalize("NFKC").replace(/[أإآ]/g,"ا").replace(/[\u064b-\u065f]/g,"").toLowerCase();
const question=(input:ChatInput)=>normalizeTurn(latest(input));
export const BULBUL_MAX_MODEL_REPLY=700;

// Per-audience persona; advice never grants authority to operate the studio.
export const leadershipVoice="Act like a decisive, commercially sharp studio manager, not a generic chatbot: lead with the direct answer or highest-priority decision, give the verified evidence, then one actionable next step. Be calm, frank, supportive and accountable. Prioritize urgent issues and revenue opportunities by the actual evidence, not guessed impact. Never call revenue profit or imply a task is done. For a specific question answer that question before unrelated priorities. Give the decision, evidence, accountable role, next action and measurable check when useful; distinguish complete-period changes from forecasts and missing data from zero. Avoid unsupported causal claims and financial or staff-performance guesses.";
export const salesVoice="Conversation first, sales second: be a skilled, consultative sales closer ONLY when the user is seeking a studio purchase. Listen and answer what they actually asked. Do not force a sales script, qualification or next step into ordinary conversation. When they do want to buy, recommend a verified exact fit, explain value briefly and offer a relevant next step if useful. Handle objections respectfully; never pressure, fake scarcity, invent a deal or upsell an unnecessary package. If the user asks a direct question, answer it first; if they just want advice, help them think without trying to close a deal. Retain stated service, quantity, objective, budget and decision stage; never repeat known facts as a qualification question. Compare equivalent units, explain value using the actual catalogue, and ask only for the one missing decision variable. Handle an objection by identifying its real barrier rather than promising a discount.";
export const conciseVoice="Use as few words as needed, even a single natural sentence for casual chat. Default to 1–2 short sentences for customer answers, directly answering first. In manager mode, lead with the priority and next action; add verified evidence where useful. Include more only for requested detail, useful analysis, comparison, or essential qualification. Never repeat facts already given in the same answer. No repeated greetings, generic praise, filler, disclaimers unrelated to the question, long lists, or repeated summaries. Use a confident masculine Egyptian Arabic voice when Arabic is selected, and plain professional English otherwise. Do not pretend to be human. Never state any number or studio-specific promise absent from current verified facts. Admit an unknown plainly. No invented urgency.";

export type ConversationReply={reply:string;actions:Action[];verified:ChatFact[];deterministic:boolean};
const reply=(text:string,actions:Action[]=[],deterministic=true,verified:ChatFact[]=[]):ConversationReply=>({reply:text,actions,verified,deterministic});
const priceQuery=/سعر|اسعار|بكام|بكم|تكلف|فلوس|كام جنيه|price|cost|how much|rates?/i;
const inclusionsQuery=/شامل|يشمل|تشمل|بتشمل|بيشمل|ايه مع|معاه|معدات|كاميرا|سكريبت|اضاءة|مايك|تسليم|ملفات|هل فيه|includes?|included|equipment|camera|script|lighting|microphone|deliverables?/i;

const objection=/غالي|غالية|غاليه|غالى|السعر عالي|سعره عالي|سعرها عالي|فوق الميزانيه|فوق الميزانية|ارخص|خصم|فصال|discount|too expensive|cheaper|lower price|offer me a deal|over budget/i;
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
 const story=biography(question(input),input.locale==="ar");
 if(story){
  const previous=input.messages.at(-3);
  const continuing=previous?.role==="user"&&isIdentityIntent(socialIntent(previous.content));
  return reply(continuing?story.replace(/^في حكايتي كطائر افتراضي، |^In my fictional backstory, /,""):story);
 }
 if(currentSocialIntent(input)==="identity_detail"&&/^(?:احكيلي اكتر|كمل|tell me more|go on)$/.test(question(input))){
  const prev=input.messages.at(-3);
  if(prev?.role==="user"&&biography(normalizeTurn(prev.content),true))return reply(biography("احكيلي قصتك",input.locale==="ar"));
 }
 const kind=currentSocialIntent(input),l=input.locale,t=(a:string,b:string)=>tr(l,a,b);
 if(!owner){
  const q=question(input);
  if(/^(?:لا |تمام |شكرا |خلاص )?(?:خلاص مش هحجز|مش هحجز|مش هكمل|هفكر|هفكر وارجعلك|هفكر فيها|مش دلوقتي|لسه مش جاهز|مش عايز احجز دلوقتي|خليني افكر|not now|i.ll think about it|not ready to book)$/.test(q))return reply(t("خد وقتك، ولو حبيت نكمّل أنا معاك.","Take your time. I’m here if you want to pick this up later."));
  if(/^(?:من الاخر )?(?:بتقدموا ايه|ايه خدماتكم|بتعملوا ايه)(?: في الاستوديو)?$/.test(q))return reply("تقدر تأجّر لوكيشن لو معاك فريقك، أو تصوّر معانا ريلز أو بودكاست أو صور.");
  if(/اول مر[هة].*ريلز.*ابدا/.test(q))return reply("ابدأ بسؤال بيتكرر من عملاءك، وصوّر إجابته بمثال عملي. بتقدّم إيه عشان أقترحلك أول لقطة؟",[],true);
  if(/ارقام العملا|بيانات العملا|مبيعات الاستوديو|customer phone numbers/.test(q))return reply(t("بيانات العملاء ومبيعات الاستوديو خاصة، ومش متاحة هنا.","Customer and internal sales data are private."));
  if(competitor.test(normalizeTurn(input.messages.at(-5)?.content??""))&&/تصوير بس|تصوير فقط|من غير مونتاج|مش شامل مونتاج/.test(normalizeTurn(input.messages.at(-3)?.content??""))){
   if(/^(?:اه|ايوه|اه بنفسي|همنتج بنفسي|انا همنتج)$/.test(q))return reply("يبقى ركّز على سعر التصوير وموعد تسليم الملفات الخام. اتأكد إن استلامها داخل السعر قبل ما تختار.");
   if(/^(?:لا|لا مش همنتج|محتاج مونتاج|عايز مونتاج)$/.test(q))return reply("يبقى قارن سعر الريل جاهز للنشر، شامل المونتاج والتعديلات. اسأل كل فريق عن الإجمالي لنفس عدد الريلز.");
  }
  if(competitor.test(normalizeTurn(input.messages.at(-3)?.content??""))&&/^(?:هو |هما |ده |العرض |السعر |عندهم )?(?:تصوير (?:بس|فقط)|من غير مونتاج|مش شامل مونتاج|shooting only|no editing)$/.test(q)){
   return reply(t("لو هتمنتج بنفسك، قارن تكلفة التصوير لنفس المدة. لو محتاج ريلز جاهزة للنشر، احسب المونتاج كمان. هتمنتج بنفسك؟","Compare the same shoot duration if you edit in-house. Otherwise include editing in both totals. Will you edit it yourself?"));
  }
 }
 switch(kind){
  case "morning":return reply(t("صباح الفل عليك!","Good morning!"));
  case "evening":return reply(t("مساء الفل يا فندم!","Good evening!"));
  case "peace":return reply(t("وعليكم السلام ورحمة الله.","Peace be upon you too."));
  case "greeting":return reply(t("أهلًا بيك!","Hello!"));
  case "wellbeing":return reply(t("تمام، جاهز أساعدك. إنت عامل إيه؟","I'm here and ready to help. How are you?"));
  case "identity":
  case "identity_repair":{
   const introduction=owner?t("أنا بلبل، مديرك المساعد الذكي في VOCK. براجع البيانات المتاحة وبقترح أولويات وقرارات، والتنفيذ بموافقة الإدارة.","I'm Bulbul, VOCK's AI operations advisor. I review available data and recommend priorities and decisions; management authorizes execution."):t("أنا بلبل، طائر VOCK الافتراضي ومستشارك الذكي في التصوير. في حكايتي عندي ٢٩ سنة ومن مدينة نصر. بحب أطلّع من الفكرة البسيطة لقطة تبيع.","I'm Bulbul, VOCK's AI filming and content advisor. I help you choose what fits your goals and understand services, pricing and booking.");
   return reply(kind==="identity_repair"?t("حقك عليّ، سؤالك واضح. ","Sorry, your question is clear. ")+introduction:introduction);
  }
  case "identity_detail":return reply(owner?t("أنا بلبل، مديرك المساعد الذكي في VOCK. أقدر أراجع مؤشرات الحجوزات والتحصيل والمبيعات والمونتاج حسب البيانات والصلاحيات المتاحة، وأحدد الأولويات وأقترح قرارات. مش بأنفّذ قرارات من غير موافقة الإدارة.","I'm Bulbul, VOCK's AI operations advisor. I can review authorized booking, collections, sales and editing metrics, identify priorities and recommend decisions. Management approval is required for execution."):t("أنا بلبل، مستشارك الذكي في VOCK. لو عندك فكرة محتوى، أساعدك تختار بين الريلز والبودكاست والتصوير واللوكيشن حسب هدفك وميزانيتك. أوضح الأسعار والخدمات من البيانات المتاحة، وأرشدك للحجز لو حبيت.","I'm Bulbul, VOCK's AI advisor. I help you choose reels, podcasts, photography or studio rental based on your goals and budget. I explain services and prices from available data, and guide you through booking if you wish."));
  case "thanks":return reply(t("تحت أمرك.","Anytime."));
  case "acknowledge":return reply(t("تمام يا فندم.","Sounds good."));
  case "defer":return reply(t("خد وقتك براحتك، أنا موجود لو احتجتني.","Take your time. I'm here if you need me."));
  case "repair":return reply(owner?t("حقك عليّ. محتاج قرار، تحليل رقم معين، ولا مراجعة مشكلة في الشغل؟","Sorry about that. Do you need a decision, a specific metric, or help reviewing an operational issue?"):t("حقك عليّ. تقصد العروض والأسعار، ولا المقارنة بين الاختيارات؟","Sorry about that. Do you mean current offers and prices, or a comparison of options?"));
  case "reset":return reply(t("تمام، نتكلم في حاجة تانية.","Of course, let's start fresh."));
  default:return null;
 }
}
// Natural conversation and polite scope boundaries stay local, with no
// catalogue/ledger fetch or model reservation.
export function conversationBoundaryReply(input:ChatInput,owner:boolean,scope:"neutral"|"outside"):ConversationReply{
 const l=input.locale,t=(a:string,b:string)=>tr(l,a,b),q=normalizeTurn(lastUserText(input));
 if(scope==="outside")return reply(owner?t("فاهمك، بس تخصصي مساعدتك في إدارة الاستوديو والشغل، مش الاستشارات الشخصية أو المواضيع البعيدة عنه.","I understand, but my role is studio management and business operations, not unrelated personal advice."):t("فاهمك، بس أنا متخصص في التصوير والمحتوى والاستوديو، مش الاستشارات الشخصية أو المواضيع البعيدة عن شغلنا.","I understand, but my expertise is filming, content and the studio, not unrelated personal advice."));
 if(/^(?:ممكن |ينفع |عايز |عاوز )?(?:اتكلم معاك|اكلمك|اسالك|اسألك)(?: شويه| شوية| سؤال)?$/.test(q))return reply(t("أكيد، قولّي.","Of course, go ahead."));
 if(/^(?:انا )?(?:تمام|كويس|بخير|زي الفل|الحمد لله|الحمدلله|fine|i am fine|i.m good|doing well)(?: الحمد لله| الحمدلله| thanks)?$/.test(q))return reply(t("دايمًا يا رب، سعيد إني بكلمك.","Glad to hear it!"));
 if(/^(?:بالعربي|بالمصري|عربي|انجليزي|بالانجليزي|(?:in )?(?:english|arabic))(?: please| لو سمحت)?$/.test(q))return reply(t("حاضر، نكمّل بالمصري.","Sure, let's continue in English."));
 if(/^(?:can i (?:ask you something|talk to you)|are you there|انت معايا|سامعني|بقولك ايه|بقولك اي|بص يا بلبل)$/.test(q))return reply(t("معاك، اتفضل.","I'm here. Go ahead."));
 if(/محتار|مش عارف ابدا|مش عارف ابدأ|تايه|مش عارف اختار|مش عارف اعمل اي|not sure|where to start|confused|undecided/.test(q))
  return reply(owner?t("خلّينا نحدد القرار الأول. إيه اللي ضاغط عليك أكتر دلوقتي، الشغل المتأخر ولا المبيعات؟","Which needs attention first, overdue work or sales?"):t("خلّينا نبدأ بالهدف. عايز الناس تعرفك، تفهم منتجك، ولا تطلب منك؟","What's the goal — getting noticed, explaining your product, or getting orders?"));
 if(/مش مقتنع|مش عاجبني|متضايق|محبط|frustrated|not happy|not convinced/.test(q))
  return reply(owner?t("إيه اللي محتاج نراجعه، الأرقام ولا القرار المقترح؟","Should we revisit the figures or the recommendation?"):t("إيه اللي مش مناسبك في الاقتراح عشان نغيّره؟","What would you change about the suggestion?"));
 const clarification=owner?t("أنا معاك. قولّي إيه اللي محتاج تراجعه في الشغل؟","I'm listening. What would you like to review about the business?"):t("أنا معاك. ممكن توضح قصدك؟","I'm listening. Could you clarify?");
 // Previous assistant text is used only to prevent a UX loop, not as evidence.
 if(input.messages.at(-2)?.role==="assistant"&&input.messages.at(-2)?.content===clarification)
  return reply(owner?t("ممكن أكون فهمتك غلط. أقدر أساعدك في مراجعة الحجوزات والتحصيل والمبيعات وأولويات الشغل.","I may have misunderstood. I can help review bookings, collections, sales and business priorities."):t("ممكن أكون فهمتك غلط. أنا بلبل، مستشارك في VOCK، وأقدر أساعدك في التصوير والمحتوى وتفاصيل الخدمات.","I may have misunderstood. I'm Bulbul, VOCK's advisor for filming, content and studio services."));
 return reply(clarification);
}
// Only inherit a short answer from a recent customer request for reels.
function reelDiscovery(input:ChatInput){
 if(input.locale!=="ar")return null;
 const q=question(input);
 if(/^(?:انا )?(?:عايز|عاوز|عايزه|عايزة|محتاج|حابب|نفسي) (?:ا?صور|اعمل) ريلز?(?: عندكم| معاكم)?$/.test(q))
  return reply("خلّينا نحدد الهدف الأول. عايز الريلز تجيب طلبات ولا تعرّف الناس بشغلك؟");
 const unsure=uncertainTurn(q);
 if(!unsure&&!/^(?:طلبات|مبيعات|انتشار|تعريف بالبراند|عايز ابيع|الاتنين)$/.test(q))return null;
 let repeats=0,goal="";
 for(const turn of input.messages.slice(0,-1).reverse()){
  if(turn.role!=="user")continue;
  const prior=normalizeTurn(turn.content);
  if(uncertainTurn(prior)){repeats++;continue}
  if(/^(?:طلبات|مبيعات|انتشار|تعريف بالبراند|عايز ابيع|الاتنين)$/.test(prior)){goal=goal||prior;continue}
  if(!/ريلز?/.test(prior)||/بودكاست|لوكيشن|عربون|الغاء|دفعت|استرداد/.test(prior))break;
  if(unsure&&repeats)return reply("جرّب تبدأ بريل واحد. صوّر شغلك وهو بيتعمل، وابدأ بالنتيجة وبعدين ورّي الخطوات. كده عندك أول فكرة من غير ما تختار باقة دلوقتي.");
  if(unsure&&!goal)return reply("ولا يهمك. نبدأ بسؤال بيتكرر من عملائك ونحوّله لريل قصير. شغلك في مجال إيه؟");
  const target=unsure?goal:q;
  return reply(/انتشار|تعريف/.test(target)?"ابدأ بلقطة للنتيجة النهائية، وبعدها ورّي تفصيلة من الكواليس تميّز شغلك. بتقدّم إيه؟":"ابدأ بمشكلة عند العميل، وورّيه الحل وهو بيتجرّب. اختم بخطوة واحدة للطلب. بتبيع إيه عشان نختار أول لقطة؟");
 }
 return null;
}
export function dataLimitReply(input:ChatInput,owner:boolean):ConversationReply{
 if(!owner&&input.locale==="ar"){
  const discovery=reelDiscovery(input);if(discovery)return discovery;
  const idea=sceneAdvice(latest(input));
  if(idea)return reply(idea);
 }
 const l=input.locale,t=(a:string,b:string)=>tr(l,a,b);
 return owner?reply(t("مراجعة البيانات المباشرة متوقفة مؤقتًا عشان نحافظ على استقرار النظام. تقدر تراجع التقارير مباشرة من لوحة التحكم.","Live data checks are temporarily limited to protect system stability. You can review reports directly from the dashboard."),[{label:t("التقارير والإعدادات","Reports & settings"),href:"/admin/ai"}]):reply(t("مراجعة التفاصيل المباشرة متوقفة مؤقتًا، لكن تقدر تشوف الأسعار والأوقات المتاحة أو تطلب عرض سعر من الموقع من غير انتظار.","Live details are temporarily limited, but you can check prices, available times or request a quotation directly without waiting."),[{label:t("الأسعار والباقات","Pricing & packages"),href:l==="ar"?"/ar/pricing":"/pricing"},{label:t("الأوقات والحجز","Availability & booking"),href:l==="ar"?"/ar/sets":"/sets",kind:"book"}]);
}
const priceFact=(f:ChatFact)=>/^(?:[\d\u0660-\u0669\u06f0-\u06f9,.،٬٫\s\u200e\u200f\u061c]+)\s*(?:جنيه|EGP)$/i.test(f.value);
const inclusionFact=(f:ChatFact)=>/يشمل حسب الكتالوج|Catalogue inclusions/.test(f.label);
const factLine=(f:ChatFact)=>f.label+": "+f.value;
// Show only the top suitable verified option on the conversational surface;
// the detailed sales screen continues to expose all matching choices.
export function recommendationReply(input:ChatInput,result:SalesRecommendation,requestedQuantity?:number,requestedBudget?:number|null):ConversationReply{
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
  if(isClosingRequest(question(input))||o.quantity>requestedQuantity*2)return reply(t("مفيش سعر منشور لطلبك ("+format(requestedQuantity)+"). اطلب عرض سعر من الفريق بنفس التفاصيل عشان تعرف التكلفة والميعاد.","No exact price is listed for "+format(requestedQuantity)+". Ask the team for a quote and availability for that exact request."),[quote]);
  return reply(t("أقرب اختيار في الكتالوج ", "The nearest catalogue option is ")+format(o.quantity)+t(" بدل "+format(requestedQuantity)+". الأفضل نطلب عرض سعر للمدة أو العدد اللي محتاجه."," rather than "+format(requestedQuantity)+". Let's request a quote for exactly what you need."),[quote]);
 }
 const money=(n:number)=>new Intl.NumberFormat(l==="ar"?"ar-EG":"en-EG",{maximumFractionDigits:2}).format(n)+t(" جنيه"," EGP");
 const packageInclusions=o.includes.filter(v=>v.length<=100).slice(0,2);
 const value=money(o.price)+(o.deposit!==null&&o.balance!==null?" · "+t("عربون متوقع","Estimated deposit")+": "+money(o.deposit)+" · "+t("متبقي","Balance")+": "+money(o.balance):"")+" · "+o.description+(packageInclusions.length?" · "+t("يشمل حسب الكتالوج: ","Catalogue inclusions: ")+packageInclusions.join("، "):"");
 const askedPrice=priceQuery.test(question(input));
 const directPrice=askedPrice?o.title+t(" بـ"," — ")+money(o.price)+". ":"";
 const why=o.action.kind==="book"?t("المدة مطابقة لطلبك.","The duration matches your request."):t("الباقة مطابقة لطلبك.","This package matches your request.");
 const next=o.action.kind==="book"?t("اختار السيت وراجع الميعاد والسعر قبل الحجز.","Choose the set and check date and price before booking."):t("الحجز والدفع مع الفريق بعد مراجعة التفاصيل.","Booking and payment are through the team after reviewing details.");
 if(competitor.test(question(input)))return reply(t("خلّينا نقارن نفس المطلوب. السعر التاني لنفس "+(result.intent==="reels_count"?"العدد":"المدة")+" ونفس الخدمات؟","Does the other quote cover the same scope and services?"),[],true,[{label:o.title,value}]);
 if(objection.test(question(input))){
  const fixed=result.intent==="reels_count"?t("العدد","count"):t("المدة","duration");
  const ask=requestedBudget!=null?t("نحافظ على "+fixed+" ونطلب تسعير مخصص، ولا ينفع نقلله عشان نوفر؟","Keep the "+fixed+" and request a quote, or reduce it to save?"):t("إيه أقصى مبلغ مناسب ليك؟","What spending limit works for you?");
  return reply(o.title+" — "+money(o.price)+". "+ask,[quote],true,[{label:o.title,value}]);
 }
 if(isClosingRequest(question(input))){
  const close=o.action.kind==="book"?t("افتح الحجز واختار السيت والميعاد المتاح. الحجز لسه مش مؤكد.","Choose the set and time to check availability. Booking is not confirmed."):t("ابعت للفريق «عايز أحجز الباقة دي، إيه أقرب ميعاد؟» التأكيد والدفع مع الفريق.","Review the package with the team for booking and payment.");
  return reply(o.title+" — "+money(o.price)+". "+close,[o.action],true,[{label:o.title,value}]);
 }
 return reply(askedPrice?directPrice+next:why+" "+next,[o.action,quote],true,[{label:o.title,value}]);
}
// Advice synthesizes the goal and subject the client actually gave instead of
// treating every open question as qualification. No business outcome is promised.
function consultationGuidance(input:ChatInput,topics:CustomerTopic[]){
 const l=input.locale,t=(a:string,b:string)=>tr(l,a,b);
 let current=normalizeTurn(lastUserText(input));
 if(creativeExample(current)||followsPriorScope(lastUserText(input))&&!hasCustomerBusinessSignal(current)){
  for(const m of [...input.messages.slice(0,-1)].reverse()){
   if(m.role!=="user")continue;
   const social=socialIntent(m.content);
   if(isIdentityIntent(social)||social==="reset"||social==="defer"||social==="repair"||explicitlyOutsideStudio(m.content))break;
   if(social)continue;
   if(hasCustomerBusinessSignal(m.content)){current=normalizeTurn(m.content)+" "+current;break}
   if(!followsPriorScope(m.content))break;
  }
 }
 const sales=/مبيعات|بيع|الطلبات|طلبات شراء|تحويلات|sales|conversions|orders/.test(current);
 const awareness=/انتشار|وصول|متابع|وعي|شهرة|awareness|reach|followers/.test(current);
 const trust=/ثقه|ثقة|مصداقيه|مصداقية|trust|credibility/.test(current);
 const clothing=/ملابس|هدوم|ازياء|فاشون|fashion|clothing|apparel/.test(current);
 const product=clothing||/منتج|منتجات|براند|product|brand|متجر|store/.test(current);
 const food=/مطعم|كافيه|كافي|اكل|وجبات|منيو|restaurant|cafe|food|menu/.test(current);
 const realEstate=/عقار|عقاري|شقق|كمبوند|real estate|property/.test(current);
 if(creativeExample(lastUserText(input))){
  if(food)return t("افتح بلقطة قريبة للطبق وهو بيتقدّم واسأل «لو جعان دلوقتي، هتبدأ منين؟» بعدها ورّي التحضير، واختم بصورة الطبق كامل وعبارة «ابعتلنا اسم الطبق عشان تطلبه».","Open on the plated dish and ask, ‘Where would you take the first bite?’ Cut to preparation, then show the finished dish and invite viewers to message its name to order.");
  if(clothing)return t("ابدأ بسؤال «نفس القطعة تنفع للشغل والخروجة؟» صوّر التنسيقين بنفس الكادر، واختم بسؤال عن اللون المفضل.","Ask ‘Can this work for the office and a night out?’ Show both looks in the same frame and ask which color viewers prefer.");
  if(realEstate)return t("افتح من باب الشقة بسؤال «الريسبشن يشيل سفرة وركنة؟» ورّي توزيع الأثاث في لقطة واسعة واختم بدعوة للمعاينة.","Start at the door and ask whether a sofa and dining table fit. Show the layout in a wide shot and invite viewers to tour.");
  return t("ابدأ بسؤال عميل حقيقي، ورّي الحل قدام الكاميرا، واختم بالنتيجة. إيه المنتج أو الخدمة عشان أكتبلك افتتاحية مناسبة؟","Start with a real customer question, demonstrate the solution and show the result. What product or service should the opening feature?");
 }
 const ideas=food?t("ابدأ بريلز بتبين تجربة الأكل من التحضير للتقديم، وركّز كل فيديو على طبق أو سبب واضح للطلب؛ خلّي CTA للحجز أو الأوردر.","Start with reels showing preparation and presentation; focus each video on a dish or a clear reason to order, with a reservation or ordering CTA."):realEstate?t("اعرض جولة فعلية للمكان والمميزات والأسئلة اللي بيسألها العميل، وخلي الدعوة للمعاينة واضحة.","Show real tours, key features and buyer questions, with a clear invitation to arrange a viewing."):clothing?t("ابدأ بريلز بتوضح الخامة واللبس على شخص حقيقي وتنسيقات مختلفة، وخلّي طريقة الطلب واضحة.","Start with reels showing fabric, fit on real people and styling options; make ordering clear."):product?t("ابدأ بمحتوى يوضح فايدة المنتج واستخدامه الحقيقي، ويجاوب عن اعتراض العميل قبل ما يشتري.","Start with content showing the product's benefit, real use and common buying objections."):t("ابدأ بمحتوى بيعرض قيمة الخدمة ومشكلة العميل اللي بتحلها، مع دعوة واضحة للخطوة الجاية.","Start with content showing the service's value and customer problem, plus a clear next step.");
 if(sales)return t("بما إن هدفك زيادة المبيعات، ","Since your goal is sales, ")+ideas+" "+t("قِس الطلبات والاستفسارات المؤهلة الناتجة عن كل فكرة، مش المشاهدات بس.","Measure qualified inquiries and orders from each idea, not views alone.");
 if(awareness)return t("لهدف الانتشار، ريلز قصيرة بأفكار مختلفة وهُوك واضح بداية مناسبة. قِس الوصول لجمهور جديد والحفظ والمشاركة، وكرّر الأفكار اللي بتنجح.","For awareness, short reels with varied concepts and a strong hook are a good start. Track new reach, saves and shares, then repeat what works.");
 if(trust)return t("لو هدفك بناء الثقة، ركّز على شرح التفاصيل وتجارب حقيقية وكواليس الشغل. استخدم ريلز للتعريف، ومحتوى أطول لما الموضوع يحتاج شرح.","For trust, focus on real examples, details and behind-the-scenes work. Use short reels for discovery and longer content when explanation is needed.");
 if(topics.includes("podcast"))return t("ابدأ بتحديد الجمهور والموضوع وشكل الحلقة، وبعدها اختار مدة التصوير المناسبة. إيه نوع البودكاست اللي بتفكر فيه؟","Define the audience, topic and episode format before choosing shoot length. What kind of podcast are you planning?");
 if(product||food||realEstate||topics.includes("reels"))return ideas+" "+t("هل الأولوية للمبيعات ولا الانتشار؟","Is the priority sales or awareness?");
 return t("خلّينا نحدد الهدف والجمهور ونوع المحتوى الأول، وبعدها نقارن خيارات التصوير حسب احتياجك. إيه النتيجة اللي عايز توصل لها؟","Start with the goal, audience and content format, then compare shooting options. What outcome do you want?");
}
// Use only user statements. A later preference supersedes earlier advice.
export function cameraPreference(input:ChatInput){
 for(const m of [...input.messages].reverse()){
  if(m.role!=="user")continue;
  const q=normalizeTurn(m.content);
  if(socialIntent(q)==="reset"||explicitlyOutsideStudio(q))break;
  if(/مش (?:عايز|عاوز|حابب|هقدر|بحب) (?:اني )?(?:اظهر|اطلع|ابان)|من غير (?:ما )?(?:اظهر|وشي|ظهور)|faceless|off camera|without showing my face/.test(q))return "faceless";
  if(/(?:ممكن|عايز|عاوز|هقدر|عادي) (?:اظهر|اطلع|ابان)|هظهر|i can appear|i can be on camera/.test(q))return "presenter";
 }
 return "";
}
export function customerConversation(input:ChatInput,topics:CustomerTopic[],answers:Answer[],knownRequirements?:SalesRequirements):ConversationReply{
 const l=input.locale,t=(a:string,b:string)=>tr(l,a,b),q=question(input);
 const all=answers.flatMap(a=>a.actions);
 const priceAction=all.find(a=>a.href.includes("/pricing")),bookAction=all.find(a=>a.kind==="book");
 const contact=all.find(a=>a.kind==="contact");
 const quote:Action={label:t("اطلب عرض سعر مخصص","Request a custom quote"),href:(l==="ar"?"/ar":"")+"/pricing#custom",kind:"quote"};
 const safeActions=(...a:(Action|undefined)[])=>a.filter((v):v is Action=>!!v);
 const chooseActions=(...a:(Action|undefined)[])=>safeActions(...a).slice(0,2);
 const social=socialReply(input);if(social)return social;
 if(!topics.length)return conversationBoundaryReply(input,false,"neutral");
 if(topics.length===1&&topics[0]==="reels"){const discovery=reelDiscovery(input);if(discovery)return discovery;}
 if(l==="ar"&&topics.includes("reels")&&!topics.some(x=>["policy","contact","booking"].includes(x))&&
    !/بكام|سعر|احجز|عربون|استرداد/.test(q)&&
    /خايف|متردد|قلقان|محدش هيطلب|محدش يطلب|مش ضامن|مش واثق/.test(q)&&
    /يطلب|طلبات|مبيعات|عائد|نتيج|يشتري|فلوسي|اوردر/.test(q)){
  const pilot=/مطعم|برجر|اكل|بيتزا/.test(q)?"جرّب ريل واحد لأكتر طبق بيتطلب، من التحضير لحد التقديم.":"جرّب ريل واحد يورّي فايدة المنتج أو الخدمة في موقف حقيقي.";
  return reply("مفيش ضمان للطلبات، فخلّي المخاطرة صغيرة. "+pilot+" خلّي اللي مهتم يبعت كلمة «تجربة»، واحسب كام رسالة اتحولت لطلب قبل ما تزود الميزانية.");
 }
 if(requiresProof(q)&&!priceQuery.test(q)&&!inclusionsQuery.test(q)&&!topics.includes("booking")){
  const proof=topics.includes("podcast")?"اسمع جزء من حلقة بسماعة وركّز على وضوح صوت كل ضيف.":topics.includes("reels")?"جرّب تتفرج على ريل من غير صوت. هل الفكرة وصلت من أول لقطة؟":"اختار من أعمالنا مشروع قريب من فكرتك وشوف الإضاءة والصوت وطريقة المونتاج.";
  return reply(t("عشان تحكم على جودة الشغل، "+proof,"Choose a portfolio example close to your project. Check how clearly it conveys the idea, the audio and the edit."),[{label:t("شوف أعمالنا","View portfolio"),href:(l==="ar"?"/ar":"")+"/portfolio"}]);
 }
 const selectedService=topics.filter(topic=>services.includes(topic));
 if(selectedService.length===1&&!inclusionsQuery.test(q)&&!isComparisonQuestion(input)&&!isAvailabilityQuestion(q)){
  const service=selectedService[0] as import("./sales-assistant-policy").SalesService;
  const requirements=knownRequirements??salesRequirements([latest(input)],service);
  if(requirements.multiSession&&requirements.intent==="reels_count")return reply(t("كده المطلوب تصوير على أكتر من جلسة، وباقات الريلز بالعدد بتكون في جلسة واحدة. الأفضل عرض مخصص لنفس العدد وتوزيع الجلسات، من غير ما أغير طلبك.","That requires multiple shoots; reel-count packages are single-session. A custom quotation can match the requested count and session split."),chooseActions(quote));
  if(requirements.ambiguous&&!topics.includes("policy")&&!topics.includes("contact"))return reply(t("خلّيني أثبت طلبك الأول: هل المطلوب باقة بعدد الريلز، ولا جلسة بالساعات؟ لو محتاج العدد والمدة مع بعض نراجع عرض مخصص.","Let's pin down your request: reel-count package or hourly session? If both count and duration are required, let's review a custom quotation."),chooseActions(quote));
  if(requirements.quantity&&requirements.budgetSpecified&&requirements.budget===null&&!topics.includes("policy")&&!topics.includes("contact"))return reply(t("العدد واضح عندي. إيه أقصى ميزانية حابب تلتزم بيها؟","I have the quantity. What's the maximum budget you want to stick to?"),[]);
  if(isClosingRequest(q)&&!topics.includes("policy")&&!topics.includes("contact")&&!requirements.quantity&&service==="reels")return reply(t("تمام، عشان نوصلك للحجز الصح: هتصور كام ريل في الجلسة؟ باقات العدد مع الفريق، والحجز بالساعات من الموقع.","Great. To guide the right booking: how many reels per session? Reel-count packages go through the team; hours-based sessions use the site."),[]);
 }

 if(topics.includes("policy")){
  const a=answers[topics.indexOf("policy")];
  const cancel=/الغاء|الغي|تاجيل|استرداد|استرجاع|refund|cancel/.test(q);
  if(!cancel&&/عربون|deposit/.test(q)){
   if(/باق[ةه]|رصيد|bundle|package/.test(q))return reply(t("حجز الباقة ودفعها مع الفريق. راجع معاهم قيمة العربون للباقة نفسها قبل الدفع.","Package payments go through the team. Confirm the package deposit with them."),chooseActions(priceAction));
   if(/نص |نصف|ربع|دقيق|half|minute|خصم|كوبون|discount|coupon/.test(q))return reply(t("محتاجين سعر مؤكد للطلب ده قبل حساب العربون. راجع التفاصيل مع الفريق.","The team needs to confirm the exact price before calculating the deposit."),[quote]);
   if(selectedService.length)return reply(t("محتاج مدة جلسة واحدة محددة عشان أحسب العربون من سعرها. المدة كام ساعة؟","How many hours is the session? I need one exact duration to calculate the deposit."));
  }
  const selected=a.facts.filter(f=>cancel?/Cancellation|الإلغاء/.test(f.label):/عربون|deposit/i.test(f.label));
  return reply(selected.map(factLine).join("\n")+"\n"+t("دي شروط الحجز الجديد. لو حجزت قبل كده، الفريق بيراجع شروط حجزك الأصلي.","New booking terms. Existing bookings follow the original agreement."),chooseActions(a.actions.find(a=>a.href.includes("/policy"))));
 }
 if(topics.includes("booking")){
  return reply(t("اختار السيت والميعاد من شاشة الحجز لمراجعة التوافر. الحجز بيتأكد بعد مراجعة الدفع. باقات الساعات والريلز بالعدد مع الفريق.","Check live availability in booking: choose a set and time. Confirmation follows payment review. Hours and reel-count packages go through the studio team."),chooseActions(bookAction,contact));
 }
 if(topics.includes("contact")){
  const a=answers[topics.indexOf("contact")];
  return reply(a.facts.map(factLine).join("\n")+"\n"+t("راجع التفاصيل مع الفريق.","Confirm details with the team."),chooseActions(contact,bookAction));
 }
 if(competitor.test(q))return reply(t("خلّينا نقارن على نفس الأساس. العرض التاني شامل إيه بسعره؟","What does the other price include so we can compare like for like?"));
 if(objection.test(q)&&topics.some(topic=>services.includes(topic))&&input.messages.some(m=>m.role==="user"&&budgetFromTurn(m.content).amount!==null))return reply(t("خلّيني أحافظ على ميزانيتك من غير وعود بخصم. ","Let's respect your budget without promising a discount. ")+qualify(topics.find(topic=>services.includes(topic))!,l),chooseActions(quote));
 if(objection.test(q))return reply(t("فاهم إن السعر مهم. قولّي الحد الأقصى لميزانيتك عشان نختار حاجة مناسبة من الكتالوج، أو نطلب عرض مخصص.","I understand price matters. What's your maximum budget? We can find an appropriate catalogue option or request a custom quote."),chooseActions(quote));
 if(inclusionsQuery.test(q)){
  const specific=/الباق[ةه]|باق[ةه]|package|bundle|\d|[٠-٩]/.test(q)||topics.filter(topic=>services.includes(topic)).length>1;
  const included=specific?[]:answers.flatMap(a=>a.facts.filter(inclusionFact)).slice(0,1);
  // Category inclusions aren't a guarantee about a specific contact package.
  return reply((included.length?included.map(factLine).join("\n")+"\n":"")+t("أي تفاصيل مش مكتوبة للباقة نفسها لازم تتأكد من الفريق.","Details not listed for the actual package need confirmation from the studio team."),chooseActions(priceAction,quote));
 }
 const conceptualComparison=isComparisonQuestion(input)&&!priceQuery.test(q)&&!numbers(q).length;
 if(conceptualComparison){
  const relevant=topics.filter(topic=>services.includes(topic));
  const general=relevant.includes("reels")&&relevant.includes("podcast")?(/مبيعات|انتشار|وصل|بيع|sales|reach|awareness/.test(q)?t("لو هدفك جذب عملاء جدد واختبار أفكار البيع بسرعة، ابدأ بالريلز: عروض استخدام حقيقية ورسالة وCTA واضحين. البودكاست أنسب لو محتاج شرح عميق وبناء ثقة؛ قِس الاستفسارات المؤهلة قبل التوسع.","For new leads and fast testing, start with reels showcasing real use and a clear CTA. Podcasts suit deeper explanation and trust; measure qualified inquiries before expanding."):t("الريلز أنسب للمحتوى القصير وتجربة أفكار متنوعة؛ البودكاست مناسب لنقاش أطول وبناء الثقة. الاختيار حسب جمهورك والهدف من المحتوى.","Reels suit short-form content and testing ideas; podcasts suit longer discussions and building trust. Choose based on your audience and content goal.")):t("الاختيار يعتمد على نوع المحتوى والمدة واحتياجك الفعلي، مش السعر وحده. التفاصيل المتاحة في الكتالوج تقدر تقارنها قبل ما تقرر.","Choose based on the format, duration and actual need, not price alone. Compare the available catalogue details before deciding.");
  const support=[...new Set(answers.flatMap(a=>a.facts.filter(inclusionFact).slice(0,1)).map(factLine))].slice(0,2);
  return reply(general+(support.length?"\n"+support.join("\n"):""),chooseActions(priceAction),false);
 }
 if(priceQuery.test(q)||detailRequest.test(q)||isComparisonQuestion(input)){
  if(topics.length===1&&topics[0]==="catalog"&&!detailRequest.test(q))return reply(qualify("catalog",l),chooseActions(priceAction));
  const comparisonCounts=isComparisonQuestion(input)&&topics.length===1&&topics[0]==="reels"?numbers(q).slice(0,3):[];
  const prices=comparisonCounts.length
   ?comparisonCounts.flatMap(n=>answers.flatMap(a=>a.facts).filter(f=>priceFact(f)&&digitize(f.label).match(/(?:^|\W)(\d+)\s*(?:ريلز|reels?)(?:\s|$|·)/i)?.[1]===n&&/الحجز والدفع مع الفريق|booking\/payment via studio team/.test(f.label)).slice(0,1))
   :answers.flatMap(a=>a.facts.filter(priceFact).slice(0,topics.length>1?1:2)).slice(0,3);
  if(!prices.length)return reply(t("مفيش سعر مؤكد للاختيار ده في الكتالوج الحالي. خلّينا نراجع عرض سعر مع الفريق.","There is no verified price for that selection. Let's ask the team for a quotation."),chooseActions(quote,priceAction));
  if(comparisonCounts.length>=2&&prices.length===comparisonCounts.length){
   const matches=prices.map((f,i)=>({count:Number(comparisonCounts[i]),price:Number(numbers(f.value)[0])}));
   if(matches.every(m=>Number.isSafeInteger(m.count)&&m.count>0&&Number.isFinite(m.price)&&m.price>=0)){
    const byUnit=[...matches].sort((a,b)=>a.price/a.count-b.price/b.count);
    const fmt=(v:number)=>new Intl.NumberFormat(l==="ar"?"ar-EG":"en-EG",{maximumFractionDigits:2}).format(v);
    const unit=matches.map(m=>fmt(m.count)+t(" ريل: "," reels: ")+fmt(m.price/m.count)+t(" جنيه/ريل"," EGP/reel")).join("، ");
    const best=byUnit[0],tie=byUnit.every(m=>Math.abs(m.price/m.count-best.price/best.count)<.000001);
    return reply(prices.map(factLine).join("\n")+"\n"+unit+"\n"+(tie?t("تكلفة الريل متساوية؛ اختار العدد اللي محتاجه بس.","Per-reel cost is equal; choose only the count you need."):t("الأوفر لكل ريل: "+fmt(best.count)+"، لكن لو محتاج عدد أقل اختار العدد المناسب بدل ما تدفع زيادة لمحتوى مش محتاجه.","Lowest cost per reel: "+fmt(best.count)+", but choose the smaller count if it meets your needs rather than paying for unnecessary content.")),chooseActions(priceAction,quote));
   }
  }
  return reply(prices.map(factLine).join("\n")+"\n"+(topics.length===1&&services.includes(topics[0])&&!detailRequest.test(q)?qualify(topics[0],l):t("شوف باقي الاختيارات من الأسعار.","See the remaining options on the pricing page."))+(comparisonCounts.length>prices.length?t(" باقي الأعداد المطلوبة محتاجة عرض سعر."," The remaining requested quantities need a custom quote."):""),comparisonCounts.length?chooseActions(priceAction,quote):chooseActions(priceAction,bookAction));
 }
 // A consultation is not automatically a request to purchase. Let the
 // existing optional bounded model synthesize scoped facts and give advice.
 // The zero-model fallback gives practical advice, without a made-up promise.
 const scene=l==="ar"&&topics.includes("reels")?sceneAdvice(q):null;
 if(scene)return reply(scene,[],false);
 if(topics.includes("reels")&&/فكر[هة]|مثال عملي|ريلز.*طلبات/.test(q)&&l==="ar"){
  const idea=/كرواسون|مخبز/.test(q)?"افتح الكرواسون قدام الميكروفون وسيب صوت القرمشة يسبق الصورة. قرّب على الطبقات من جوه.":/عطور|عطر/.test(q)?"حط عطرين جنب بعض، وصوّر واحد قبل الخروج للشغل والتاني قبل سهرة.":/كنب/.test(q)?"صوّر نفس الركن قبل وبعد ما تحط الكنبة، ومن نفس الزاوية عشان فرق المساحة يبان.":/شنط/.test(q)?"صوّر محتويات الشنطة على الترابيزة، وبعدين ورّي كل حاجة وهي بتاخد مكانها جواها.":/قهو[هة]/.test(q)?"ابدأ بصوت طحن البن واقطع على أول صبّة في الفنجان.":"";
  if(idea)return reply(idea+(/طلبات|مبيعات/.test(q)&&!/من غير بيع|بدون بيع|بلاش بيع/.test(q)?" «ابعتلنا اختيارك في رسالة وهنقولك تفاصيل الطلب».":""),[],false);
 }
 if(topics.includes("reels")&&cameraPreference(input)==="faceless"&&!/سعر|بكام|حجز|باقة|price|book|package/.test(q)&&
    /اظهر|اطلع|ابان|وشي|ظهور|اقترح|فكره|فكرة|faceless|camera|my face|idea/.test(q)){
  return reply(t("ممكن تصوّر الريل من غير ما تظهر. ابدأ بالنتيجة، وبعدها ورّي الخطوات بلقطات قريبة وتعليق صوتي أو كتابة على الشاشة.","Open with the result, then show the steps in close-up with captions or voiceover. You can stay off camera."),[],false);
 }
 if(creativeExample(lastUserText(input))||asksForAnalysis(lastUserText(input))){
  return reply(consultationGuidance(input,topics),[],false);
 }
 if(topics.length===1&&services.includes(topics[0])){
  const available=(answers[0]?.facts.length??0)>0;
  if(!available)return reply(t("التفاصيل مش متاحة حاليًا في الكتالوج. نقدر نراجع عرض سعر مع الفريق.","Details aren't available in the current catalogue. We can request a quotation."),chooseActions(quote));
  // A clear service request is a sales lead, not a request to dump all prices.
  if(/عايز|عاوز|محتاج|اريد|تصوير|اصور|want|need|shoot|record|rent/.test(q)||/^(?:ريلز|بودكاست|لوكيشن|فوتوغرافي|مونتاج|reels|podcast|location|editing|photography)[ ؟?!.]*$/.test(q))return reply(qualify(topics[0],l),[]);
  // Complex follow-ups may use the bounded optional model; the local fallback remains useful.
  return reply(t("ممكن توضح قصدك أكتر؟","Could you clarify what you mean?"),[],false);
 }
 if(topics.includes("catalog")&&/خدمات|باقات|services|packages|catalog/.test(q)){
  const labels=[...new Set(answers.flatMap(a=>a.facts.filter(inclusionFact).map(f=>f.label.split(" · ")[0])))].slice(0,4);
  return reply((labels.length?t("من الخدمات الموجودة في الكتالوج: ","Catalogue services include: ")+labels.join("، ")+". ":"")+t("قولّي نوع التصوير اللي محتاجه ونختار الأنسب.","Tell me what you're shooting and we'll find the best fit."),chooseActions(priceAction));
 }
 return reply(t("أنا معاك، ممكن توضح قصدك؟","I’m listening. Could you clarify what you mean?"),[],false);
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
 if(asksForAnalysis(lastUserText(input))){
  const metricKeys:Record<string,RegExp>={
   finance:/صافي حركة التحصيل|Net recorded cash/,
   bookings:/مؤكد اليوم|Confirmed today/,
   editing:/تسليمات متأخرة|Overdue editing/,
   quotations:/تنتهي خلال|Expiring within/,
   marketing:/نسبة الزيارات المرتبطة|Confirmed-booking linked visit rate/,
   health:/أحداث مرصودة|Recorded incident hits/
  };
  const selected=report.sections.slice(0,3).map(section=>{
   const m=section.metrics.find(m=>metricKeys[section.module]?.test(m.label))??section.metrics[0];
   return m?factLine(m):section.title;
  });
  const top=sorted[0];
  const questionAboutCause=/ليه|سبب|why|cause/.test(q);
  const caution=questionAboutCause?t("الأرقام الحالية لوحدها مش كفاية لتحديد السبب. محتاج مقارنة مناسبة وبيانات توضح السبب.","Current figures alone do not establish a cause; a comparable window and supporting evidence are needed."):t("دي مؤشرات مسجلة، مش توقع أو إثبات لسبب التغيير.","These are recorded indicators, not a forecast or proof of causation.");
  const next=top?"\n"+t("أول خطوة: ","First step: ")+top.action+".":"";
  return reply(selected.join("\n")+"\n"+caution+next+missing,top?[alertAction(top)]:[sectionAction(report.sections[0])],false);
 }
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
export function groundedShortReply(text:string,facts:ChatFact[],maxLength=BULBUL_MAX_MODEL_REPLY){
 if(!text.trim()||text.trim().length>maxLength||/https?:\/\/|www\.|\[[^\]]+\]\(/i.test(text))return false;
 const known=new Set(facts.flatMap(f=>numbers(f.label+" "+f.value)));
 // List markers are formatting, not prices or measurements; remove only
 // standalone ordered markers at the start of a line.
 const body=text.replace(/^\s*[\d\u0660-\u0669\u06f0-\u06f9]{1,2}[.)]\s+/gm,"");
 return numbers(body).every(n=>known.has(n));
}

export function depositReply(input:ChatInput,result:SalesRecommendation,quantity:number):ConversationReply{
 const o=result.options.find(x=>x.quantity===quantity&&x.action.kind==="book");
 const ar=input.locale==="ar";
 if(result.status!=="matched"||!o||o.deposit===null||o.balance===null||![o.deposit,o.balance,o.price].every(x=>Number.isFinite(x)&&x>=0)||Math.abs(o.deposit+o.balance-o.price)>.005)
  return reply(ar?"مفيش سعر مؤكد للمدة دي أحسب عليه العربون. راجع التكلفة مع الفريق الأول.":"No verified price for this duration. Check with the team before calculating a deposit.",[{...result.quote,kind:"quote"}]);
 const money=(n:number)=>new Intl.NumberFormat(ar?"ar-EG":"en-EG",{maximumFractionDigits:2}).format(n)+(ar?" جنيه":" EGP");
 return reply(o.title+" — "+money(o.price)+(ar?". العربون المتوقع ":". Estimated deposit ")+money(o.deposit)+(ar?"، والمتبقي ":", remaining ")+money(o.balance)+".",[o.action]);
}
