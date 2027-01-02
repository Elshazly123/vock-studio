import {biography} from "./bulbul-profile";
import type {ChatInput} from "./chat-policy";
export type SocialIntent="morning"|"evening"|"peace"|"greeting"|"wellbeing"|"identity"|"identity_detail"|"identity_repair"|"thanks"|"acknowledge"|"defer"|"repair"|"reset";

// Egyptian colloquial spellings are not different intents. Normalize only for
// matching; the original text is still sent to the optional model verbatim.
export function normalizeTurn(s:string){
 return s.normalize("NFKC").replace(/[أإآ]/g,"ا").replace(/ى/g,"ي")
  .replace(/[\u064b-\u065f\u0670\u0640]/g,"").toLowerCase()
  .replace(/[\u0660-\u0669\u06f0-\u06f9]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)<0x6f0?0x660:0x6f0)))
  .replace(/[!?؟،.،;؛:]+/g," ").replace(/\s+/g," ").trim();
}
export const lastUserText=(input:ChatInput)=>input.messages.at(-1)?.content??"";
export const currentTurn=(input:ChatInput)=>normalizeTurn(lastUserText(input));
const stripped=(s:string)=>normalizeTurn(s).replace(/(?:^|\s)يا (?:بلبل|بلبول)(?=\s|$)/g," ").replace(/^(?:بلبل|bulbul)\s+|\s+(?:بلبل|bulbul)$/g,"").replace(/\s+/g," ").trim().replace(/^(?:طب|طيب) /,"");

// Catalogue discovery is different from calendar availability. Explicit
// dates/slots remain calendar questions even if packages are also mentioned.
export type CatalogueIntent="offers"|"alternatives"|"packages";
export const competitor=/ارخص (?:عند غيركم|بره|برا)|(?:لقيت |في |عند )(?:مكان|استوديو|ستوديو|حد).{0,30}ارخص|(?:غيركم|منافس|مكان تاني|ستوديو تاني).{0,25}ارخص|cheaper elsewhere|another studio.{0,30}cheaper/i;
export function catalogueIntent(text:string):CatalogueIntent|null{
 const q=normalizeTurn(text);
 const slots=/مواعيد|موعد|الساعه (?:[0-9]|كام)|الساعة (?:[0-9]|كام)|فاضي|فاضية|slots?|calendar|available times|what time/.test(q);
 if(slots||competitor.test(q)&&!/بدائل|بديل|وريني|alternatives|show me/.test(q))return null;
 const offer=/عروض|(?:^| )عرض(?: |$)|(?:^| )اوفر(?:ات)?(?: |$)|اوفرا?ت|خصم|خصومات|تخفيض|برومو|promotions?|deals?|special offers?|discounts?|(?:^| )offers?(?: |$)/.test(q)&&!/عرض سعر|custom quot|request a quot|price quot/.test(q);
 if(/ارخص|cheaper|بدائل|بديل|alternatives?/.test(q)&&!slots)return "alternatives";
 if(offer)return "offers";
 if(/بكره|بكرة|النهارده|الاسبوع|tomorrow|today at/.test(q)&&!/باقات|packages|bundles/.test(q))return null;
 if(/بدائل|بديل|اختيارات تاني[ةه]|خيارات تاني[ةه]|حاج[ةه] تاني[ةه]|حل تاني|اختيار تاني|في (?:ارخص|الارخص)|فيه ارخص|حاجة ارخص|حاجه ارخص|alternatives?|other (?:options?|choices?)|cheaper option|anything cheaper/.test(q))return "alternatives";
 if(/(?:كل|اي|ايه|اى|انهي|اعرض|وريني|شوف|عايز اعرف|عاوز اعرف|متاح|متوفر|عندكم|عندك|current|available|show|list|what).*(?:باقات|الباقات|packages|bundles)|(?:باقات|الباقات|packages|bundles).*(?:متاح|متوفر|عندكم|عندك|ايه|اي |current|available)|^(?:الباقات|باقات|packages|bundles)$/.test(q))return "packages";
 return null;
}
export function dependentOfferQuery(text:string){
 const q=normalizeTurn(text);
 return catalogueIntent(text)==="offers"&&!/العروض|عروض|offers|deals|promotions|خصومات/.test(q)&&/خصم|عليه|عليها|عليهم|for that|اوف[ر]?/.test(q);
}
export function isMisunderstanding(text:string){
 const q=stripped(text);
 return /^(?:لا )?(?:(?:انت|انتا|انته) )?(?:مش فاهمن[يى]|مش فاهم قصد[يى]|فهمتن[يى] غلط|فهمت غلط|مش ده قصدي|مش دا قصدي|مش ده اللي بسال عنه|مش بترد على سؤالي|مش بتجاوب على سؤالي|رد على سؤالي|جاوبني الاول|you (?:misunderstood|don't understand me|didn't answer my question)|that.s not what i meant)(?: يا بلبل)?$/.test(q);
}

// Match complete conversational turns, not keywords within a business
// question: "مساء الفل، بكام الريلز؟" still deserves a price answer.
export function socialIntent(s:string):SocialIntent|null{
 let q=stripped(s);
 if(biography(q,true))return "identity_detail";
 // A greeting followed by a wellbeing question is still entirely social.
 q=q.replace(/^(?:مساء|صباح) (?:الفل|الخير|النور|الورد) (?=(?:انت |انتا |عامل |ازيك|اخبارك|وانت ))/,"").replace(/^ازيك (?=عامل |انت |انتا |اخبارك)/,"");
 if(/^(?:صباح (?:الخير|الفل|النور|الورد|الياسمين|الجمال)|good morning)(?: عليك)?$/.test(q))return "morning";
 if(/^(?:مساء (?:الخير|الفل|النور|الورد|الياسمين|الجمال)|good evening)(?: عليك)?$/.test(q))return "evening";
 if(/^(?:السلام عليكم(?: ورحمه الله(?: وبركاته)?)?|سلام عليكم|وعليكم السلام)$/.test(q))return "peace";
 if(/^(?:اهلا(?: بيك| وسهلا)?|هاي|هلا|مرحبا|هالو|hello|hi|hey|اهلين|ازيك يا صاحبي)$/.test(q))return "greeting";
 if(/^(?:(?:وانت|و انت|انت|انتا|انته|حضرتك) )?(?:عامل (?:ايه|اي|اية|ايه حالك)|ازيك|ازيّك|اخبارك(?: (?:ايه|اي|اية))?|ايه اخبارك|طمني عليك|كيف حالك|كيفك|how are you(?: doing)?|how's it going|what's up)(?: (?:الاول|في الاول|النهارده|اليوم|يا صاحبي|يا عم|يا باشا|يا حبيبي|يا نجم|يا كبير))?$/.test(q))return "wellbeing";
 const who=q.replace(/^(?:ممكن|معلش|من فضلك|لو سمحت|يا ريت|ياريت|ما|مش ممكن) /,"").replace(/ (?:يا باشا|يا عم|يا صاحبي|يا نجم|لو سمحت|من فضلك|بقي|بقا|الاول|في الاول)$/,"");
 if(/^(?:(?:انت|انتا|انته) )?(?:مش عارف|مش فاهم|مابتعرفش|ما بتعرفش) (?:انت |انتا )?(?:مين|ايه|اى|اسمك|دورك ايه)$|^(?:you don['’]?t know who you are|don['’]?t you know who you are)$/.test(who))return "identity_repair";
 const intro=/^(?:(?:عرفني|تعرفني|عرفني انت|عرفني شويه|عرفني شوية) (?:(?:عن |علي |على |ب )?نفسك|بنفسك|عليك|عنك)|(?:احكيلي|احكي لي|كلمني|قوللي|قول لي|قولي) (?:عن نفسك|عنك|مين انت|انت مين)|(?:عايز|عاوز|حابب) (?:اتعرف عليك|اعرفك|اعرف عنك|اعرف انت مين|اعرف عن نفسك)|اتعرف عليك|عرف نفسك|قدم نفسك|tell me about yourself|introduce yourself)(?: (?:اكتر|اكثر|شوية|شويه|بالتفصيل|more|a bit more))?$/;
 const basic=/^(?:(?:انت|انتا|انته|حضرتك) (?:مين|ايه|اي|اية|انسان|بني ادم|روبوت|ai|ذكاء اصطناعي|شخص حقيقي|بوت)|(?:مين|من) (?:انت|انتا|انته)|انا بكلم مين|اسمك (?:ايه|اي|اية)|(?:ايه|اي|اية) اسمك|who are you|what are you|what is your name|what['’]s your name|are you human)$/;
 const capability=/^(?:(?:(?:انت|انتا|انته) )?(?:بتعمل (?:ايه|اي|اية)|بتفيدني (?:بايه|باي)|تقدر (?:تعمل (?:ايه|اي)|تساعدني (?:ازاي|في ايه|في اي))|ممكن تساعدني ازاي|دورك (?:ايه|اي)|وظيفتك (?:ايه|اي)|ايه دورك|ايه اللي بتعمله|ايه اللي تقدر تساعدني فيه|اقدر استفيد منك ازاي)|what (?:do you do|can you do|can you help me with)|how can you help me)$/;
 if(capability.test(who)||/^(?:tell me more about yourself)$/.test(who))return "identity_detail";
 if(intro.test(who))return / (?:اكتر|اكثر|شوية|شويه|بالتفصيل|more|a bit more)$/.test(who)?"identity_detail":"identity";
 if(basic.test(who))return "identity";
 if(/^(?:شكرا(?: ليك| جدا)?|الف شكر|تسلم(?: يا باشا| ايدك)?|متشكر|مشكور|thanks(?: a lot)?|thank you)$/.test(q))return "thanks";
 if(/^(?:(?:لا )?تمام(?: يا باشا| كده| كدة| عليك)?|ماشي|اوكي|اوك|حلو(?: جدا)?|جميل|كويس|الحمد لله(?: تمام)?|انا تمام(?: الحمد لله)?|انا كويس(?: الحمد لله)?|الحمدلله|ok(?:ay)?|great|good|i'm good|fine thanks)$/.test(q))return "acknowledge";
 if(/^(?:(?:لا )?مش (?:محتاج حاجة|عايز حاجة|عاوز حاجة|عايز احجز|عاوز احجز|هحجز)(?: دلوقتي| حاليا| النهارده)?|لسه بفكر|محتاج افكر(?: شويه| شوية)?|هراجع (?:الفريق|شريكي) وارجعلك|سيبني افكر|خليني افكر|مش جاهز دلوقتي|let me think(?: about it)?|i need to think|هفكر(?: وارجعلك)?|مش دلوقتي|بعد اذنك مش دلوقتي|مش مستعجل|not now|not ready(?: yet)?|i'll think about it|just browsing)$/.test(q))return "defer";
 if(isMisunderstanding(s))return "repair";
 if(/^(?:(?:انا )?(?:مقولتش|ما قولتش|ماقلتش) (?:اني )?(?:عايز|عاوز|هحجز)(?: احجز)?|(?:انا )?بس بسال|انا بسال بس|رد على سؤالي|جاوبني الاول|مش ده قصدي|مش ده اللي بسال عنه|you didn't answer my question|just asking)$/.test(q))return "repair";
 if(/^(?:غير الموضوع|خلينا في موضوع تاني|نغير الموضوع|نبدأ من جديد|نبدا من جديد|انسي اللي فات|start over|new topic|forget that)$/.test(q))return "reset";
 return null;
}

export const isIdentityIntent=(kind:SocialIntent|null)=>kind==="identity"||kind==="identity_detail"||kind==="identity_repair";
const identityFollowup=(text:string)=>/^(?:يعني )?(?:عرفني|احكيلي|احكي لي|قوللي|قول لي|قولي|كلمني|وضحلي|وضح لي) (?:اكتر|اكثر|شوية|شويه|بالتفصيل)$|^(?:كمل|كمل كلامك|ازاي يعني|يعني ازاي|tell me more|go on|elaborate)$/.test(stripped(text));
// Use only recent, user-authored turns to resolve a dependent introduction.
// A new business question, reset or unrelated topic terminates identity context.
export function currentSocialIntent(input:ChatInput):SocialIntent|null{
 const latest=lastUserText(input),direct=socialIntent(latest);
 if(direct)return direct;
 if(!identityFollowup(latest))return null;
 for(const m of [...input.messages.slice(0,-1)].reverse()){
  if(m.role!=="user")continue;
  if(isIdentityIntent(socialIntent(m.content)))return "identity_detail";
  if(!identityFollowup(m.content))break;
 }
 return null;
}

// Only genuinely dependent short turns inherit a prior data scope. A fresh
// open question should not be silently answered using yesterday's subject.
export const uncertainTurn=(q:string)=>/^(?:(?:انا|بصراح[هة]|والله|لسه|لا|برضو|بردو) )*(?:مش ?عارف[هة]?|معرفش|مش محدد[هة]?|محتار[هة]?|مش متاكد[هة]?|مش عارفين|معنديش فكر[هة]|مش عارف[هة]? احدد|مش عارف[هة]? كام)(?: (?:لسه|بصراح[هة]|برضه|برده|برضو|بردو|والله|العدد|ريل|ريلز|بالظبط|كام))*$/u.test(q);
export function followsPriorScope(text:string){
 const q=normalizeTurn(text);
 if(socialIntent(text))return false;
 if(uncertainTurn(q)||/^(?:طلبات|مبيعات|انتشار|تعريف بالبراند|عايز ابيع|الاتنين)$/.test(q))return true;
 if(/^(?:(?:طب|طيب|تمام) )?(?:(?:تنصحني|ممكن) )?(?:ابدا ازاي|ازاي ابدا|ابدا بايه|اعمل ايه|اختار ازاي|تنصحني بايه|how should i start|where do i start|what should i do)$/.test(q))return true;
 if(/^(?:(?:طب|طيب|تمام|لا) )?(?:(?:لو|خليها|عايز|عاوز) )?(?:ساع[ةه](?: واحد[ةه])?|ساعتين|[0-9]+ ?(?:ساع[ةه]|ساعات|hours?)|one hour|two hours)(?: بس)?(?: بكام| بكام بقي| سعرها كام| هتبقي بكام| بكم)?$/.test(q))return true;
 if(catalogueIntent(text)==="alternatives"||dependentOfferQuery(text))return true;
 if(/^(?:انا |طب |طيب )?(?:معايا|معاي|ميزانيتي|الميزانيه|الميزانية|ممكن اقل|في ارخص|فيه ارخص|ممكن خصم|غالي علينا|غالية علينا|عايز احجز|عاوز احجز|تمام احجز|احجزلي|احجز لي|احجز|عايز احجزها|عايز احجزه|خلاص موافق|book it|let.s book|ready to book|تلاتة|خمسة|عشرة|خمستاشر|عشرين|ساعتين|ريلين)(?:\s|$)/.test(q))return true;
 if(/^(?:(?:طب|طيب) )?(?:وانت |و انت |انت |انتا |حضرتك )?(?:شايف (?:كده|كدة|كدا|ده|دا)|رايك (?:ايه|اي|في كده|في ده|في دا)|ايه رايك|تفتكر كده|تفتكر ده|what do you think|do you think so)$/.test(q))return true;
 return /^(?:طب |طيب |تمام طب |و |وبالنسبه |وبالنسبة )?(?:بكام|بكم|كام|السعر|سعرها|سعره|الاسعار|تكلفته|تكلفتها|تفاصيل|ايه التفاصيل|ايه النظام|ليه|ازاي|امتي|هل (?:ده|دي|دا)|هو (?:ده|دا)|هي دي|الفرق|انهي|اي واحد|والتاني|و التاني|ودي|وده|و ده|و دي|الباقه|الباقة|العربون|باقي|المتبقي|شامل|بتشمل|يشمل|من غير|معايا|معاي|ميزاني(?:تي|ة)|ميزانيه|حد اقصي|ارخص|غالي|غالية|خصم|price|how much|why|what about|and |details|which one|includes?|is that|does that|cheaper|too expensive|budget|up to)(?:\s|$)/i.test(q)
  ||/^\d{1,7}(?:\s*(?:جنيه|ساعة|ساعات|ساعه|ريلز|ريل|egp|hours?|reels?))?$/.test(q)
  ||/^(?:طب |طيب )?(?:يعني |اه |ايوه )?(?:ده|دا|دي|دول|نفسه|نفسها|كده|كدا|اللي فات|الاول|التاني|that|this|those)(?:\s|$)/i.test(q);
}

export function asksForAnalysis(text:string){
 const q=normalizeTurn(text);
 return /شايف (?:كده|كدة|كدا|ده|دا)|حلل|تحليل|قارن|الفرق|تنصحني|تنصحني بايه|تنصحني باي|رايك|تقييم|قيم|محتار|افضل|انسب|اقتراح|اقترح|استراتيجي|خطة|خطه|ازاي احسن|ازاي ازود|ازاي اكبر|عايز ازود|عاوز ازود|عايز احسن|عايز اعمل محتوي|عاوز اعمل محتوي|هل (?:ده|دا|دي) مناسب|ايه السبب|سبب|(?:^| )و?ليه(?= |$)|compare|analysis|analy[sz]e|recommend|advice|strategy|what should|best|why|how (?:can|should) i|pros and cons/i.test(q);
}

// A quote request is eligible only when the *latest* user turn is asking
// about a transaction/price/quantity or actually answering a qualification.
// Past quantities are not permission to keep selling when the user changes intent.
export function asksForRecommendation(text:string){
 const q=normalizeTurn(text);
 if(socialIntent(text)||catalogueIntent(text))return false;
 const transactional=/سعر|اسعار|بكام|بكم|كام جنيه|تكلف|ميزان|معايا|معاي|حد اقصي|خصم|غالي|ارخص|باق[ةه]|احجز|حجز|price|cost|how much|budget|discount|cheaper|expensive|package|bundle|book/i;
 const amount=/\d+\s*(?:ريلز?|ساع[ةه]|ساعات|reels?|hours?|hrs?)|ساعتين|ساعتان|two hours|one hour|ساعة واحدة/i;
 if(asksForAnalysis(text)&&!transactional.test(q))return false;
 if(transactional.test(q)||amount.test(q)||/^\d{1,7}$/.test(q))return true;
 return false;
}

export function hasCustomerBusinessSignal(text:string){
 return catalogueIntent(text)!==null||/استوديو|ستوديو|vock|فوك|محتوي|براند|منتج|شركة|مشروع|تسويق|مبيعات|تصوير|فيديو|ريلز?|بودكاست|لوكيشن|مونتاج|حجز|احجز|سعر|اسعار|بكام|باق[ةه]|ميزان|قسط|عربون|معدات|مايك|كاميرا|studio|shoot|content|brand|product|marketing|video|reels?|podcast|rental|booking|price|package|budget/i.test(normalizeTurn(text));
}


// Personal and unrelated advice must not revive a prior studio sales scope.
// Explicit creative-production / studio work is still legitimate, even when
// the content features a relationship, birthday, or personal occasion.
export function explicitlyOutsideStudio(text:string){
 const q=normalizeTurn(text);
 const off=/خطيب[تيه]|حبيب[تيه]|مراتي|زوجتي|جوزي|زوجي|صاحبتي|صاحبي زعل|زعلت مني|اتخانقنا|علاقتنا|مشكل[ةه] شخصي[ةه]|رساله اعتذار|رسالة اعتذار|اعتذر (?:لها|له)|اصالح(?:ها|ه)|(?:^|\s)(?:طلق|طلاق)(?:\s|$)|relationship advice|girlfriend|boyfriend|my (?:wife|husband|partner)|apologi[sz]e to|علاج|دواء|دوا|اعراض|تشخيص|medical advice|diagnos|ماتش|نتيجه المباراه|نتيجة المباراة|football score|طقس|درجه الحراره|weather forecast|واجب مدرس|حل المساله|حل المسألة|انشاء كود|اكتب كود|write (?:python|javascript|code)|سعر الدولار|تداول|اسهم|استثمار في البورصه|crypto trade/.test(q);
 const creative=/استوديو|ستوديو|vock|فوك|تصوير|اصور|صوّر|فيديو|ريلز?|بودكاست|لوكيشن|مونتاج|سكريبت|محتوي|حمله تسويقيه|حملة تسويقية|براند|جلسه تصوير|جلسة تصوير|مبيعات|حجوزات|تحصيل|كوتيشن|عميل|موظف|فريق العمل|ادار[ةه] الشغل|crm|studio|shoot|video|reels?|podcast|content|brand|campaign|sales|customers|staff|collections/.test(q);
 return off&&!creative;
}

// If a correction follows an answer that is already the current verified
// answer, repeating it word-for-word is not a correction. The prior assistant
// text is used solely for equality, never as a source of business facts.
export function repairFollowup(input:ChatInput,owner:boolean,previousReply:string,currentReply:string):string|null{
 if(previousReply.trim()!==currentReply.trim())return null;
 const ar=input.locale==="ar",intent=catalogueIntent(lastUserText(input));
 if(owner)return ar?"حقك عليّ. محتاج قرار عملي من الأرقام دي، ولا تفسير مؤشر محدد؟":"Sorry. Do you need a concrete decision from those figures or an explanation of a specific metric?";
 if(intent==="offers"||intent==="packages")return ar?"حقك عليّ. تقصد عروض نفس الخدمة في حدود ميزانيتك، ولا كل عروض الاستوديو؟":"Sorry. Do you mean offers for the same service within your budget, or all studio offers?";
 if(intent==="alternatives")return ar?"حقك عليّ. محتاج بديل بنفس العدد والمدة، ولا ممكن نغيرهم عشان نوصل لسعر أقل؟":"Sorry. Do you need the same quantity and duration, or can we change them to lower the price?";
 return ar?"حقك عليّ. تقصد السعر نفسه، ولا تفاصيل الخدمة والترشيح الأنسب؟":"Sorry. Do you mean the price itself, or the service details and best fit?";
}

// Follow the user's language, ignoring assistant messages, short numbers and brand names.
export function dialogueLanguage(input:ChatInput):ChatInput["locale"]{
 for(const m of [...input.messages].reverse()){
  if(m.role!=="user")continue;
  const q=normalizeTurn(m.content);
  if(/^(?:بالانجليزي|انجليزي|in english|english)(?: please| لو سمحت)?$/.test(q))return "en";
  if(/^(?:بالعربي|بالمصري|عربي|in arabic|arabic)(?: please| لو سمحت)?$/.test(q))return "ar";
  if(/[ء-ي]/.test(q))return "ar";
  if(/\b(?:i|we|can|could|is|are|do|does|what|why|which|when|where|how|please|hello|hi|thanks|need|want|my|your|show|tell|give|help|compare|cheaper|alternatives|offers|prices|recommend|explain|yes|no)\b/.test(q))return "en";
 }
 return input.locale;
}

export function creativeExample(text:string){
 const q=normalizeTurn(text);
 return /(?:مثال|فكره|فكرة|سكريبت|سيناريو|نموذج|example|script|storyboard|sample).{0,35}(?:ريل|فيديو|اعلان|محتوي|video|reel|ad spot)|^(?:طب |طيب )?(?:اديني |هات |ممكن |give me )?(?:مثال(?: عملي)?|an example|a sample)$/.test(q);
}
