import type {SalesIntent,SalesService} from "./sales-assistant-policy";
import {normalizeTurn,catalogueIntent} from "./bulbul-conversation";

const words:Record<string,number>={
 "واحد":1,"واحدة":1,"اتنين":2,"اثنين":2,"تلاتة":3,"تلات":3,"ثلاثة":3,"ثلاث":3,"اربعة":4,"اربع":4,"خمسة":5,"خمس":5,"ستة":6,"ست":6,"سبعة":7,"سبع":7,"تمانية":8,"تماني":8,"ثمانية":8,"ثمان":8,"تسعة":9,"تسع":9,"عشرة":10,"عشر":10,"عشرين":20,"عشرون":20,"تلاتين":30,"ثلاثين":30,"خمسين":50,"مية":100,"مائة":100,
 one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,fifteen:15,twenty:20,thirty:30,
};
const numberWord="(?:"+Object.keys(words).sort((a,b)=>b.length-a.length).join("|")+")";
const fifteen="(?:خمستاشر|خمسة عشر|خمس عشرة|خمستاش|fifteen)";
const numberToken="(?:[0-9]+(?:\\.[0-9]+)?|"+fifteen+"|"+numberWord+")";
const countToken="(?:[0-9]+|"+fifteen+"|"+numberWord+")";
const val=(s:string)=>/^[0-9]+(?:\.[0-9]+)?$/.test(s)?Number(s):new RegExp("^"+fifteen+"$").test(s)?15:words[s];
export const saleText=(s:string)=>s.normalize("NFKC").replace(/[أإآ]/g,"ا").replace(/ى/g,"ي").replace(/[\u064b-\u065f\u0670\u0640]/g,"").toLowerCase().replace(/[\u0660-\u0669\u06f0-\u06f9]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)<0x6f0?0x660:0x6f0))).replace(/[,،٬](?=\d{3}(?:\D|$))/g,"").replace(/٫/g,".").replace(/[!?؟،;؛:]+/g," ").replace(/\s+/g," ").trim();

export type SalesRequirements={quantity:number|null;intent:SalesIntent;budget:number|null;budgetSpecified:boolean;ambiguous:boolean;multiSession:boolean};
const amountRE=(unit:string)=>new RegExp("(?:^|\\s)("+countToken+")\\s*(?:"+unit+")(?=\\s|$|[.،؟?!])","g");
// Never round a mixed duration down to a listed session or reuse an old quote.
export function fractionalDuration(raw:string){
 const q=saleText(raw);
 return /(?:\d+[.,]\d+|\d+\/\d+|\d+⁄\d+)\s*(?:ساع|hours?|hrs?\b|h\b)|ساع(?:تين|تان|ات|[ةه])\s*(?:و\s*|الا\s*)(?:نص|ربع|ثلث|تلت|\d+\s*دقيق)|(?:نص|نصف|ربع|ثلث|تلت) ساع|(?:half|quarter) (?:an? )?hour|hours? and (?:a )?(?:half|quarter|\d+ min)/.test(q);
}
export function turnQuantity(text:string,service:SalesService):{quantity:number;intent:SalesIntent}|null{
 const q=saleText(text);
 if(fractionalDuration(text))return null;
 // Exact count and duration are different measures; never equate them.
 const reels=[...q.matchAll(amountRE("ريلز?|reels?"))].map(m=>val(m[1]));
 const hours=[...q.matchAll(amountRE("ساع[ةه]|ساعات|hours?|hrs?|h"))].map(m=>val(m[1]));
 if(/(?:^|\s)ريلين(?=\s|$)/.test(q))reels.push(2);
 if(/(?:^|\s)(?:ريل واحد|ريل واحدة|one reel)(?=\s|$)/.test(q))reels.push(1);
 if(/(?:^|\s)(?:ساعتين|ساعتان)(?=\s|$)/.test(q))hours.push(2);
 if(/(?:^|\s)ساعة واحدة(?=\s|$)/.test(q))hours.push(1);
 if(!hours.length&&!reels.length&&/(?:^| )(?:(?:ل|ب)?ساع[ةه]|an hour)(?: |$)/.test(q)&&!/[0-9]|نص|نصف|ربع|(?:^| )كام ساع|كل ساع|الساع|ولا| الا |دقيق|half|minute|ونص|وثلث/.test(q.replace(/(?:بحد اقصي|معايا|ميزانيتي) [0-9]+(?: جنيه)?/g,"")))hours.push(1);
 if(reels.some(x=>x!==reels[0])||hours.some(x=>x!==hours[0])||reels.length&&hours.length)return null;
 if(reels.length&&service==="reels")return {quantity:reels[0],intent:"reels_count"};
 if(hours.length&&!reels.length)return {quantity:hours[0],intent:/باق[ةه]|رصيد|package|bundle|على كذا جلس[ةه]|علي كذا جلس[ةه]|علي كذا يوم/.test(q)&&service!=="photography"?"hours_package":"session"};
 return null;
}
const budgetRE=new RegExp("(?:ميزاني(?:تي|ة|ه)|ميزانيه|معايا|معاي|حد اقصي|حدود|budget|up to|no more than)(?:\\s+(?:هي|عندي|حوالي|في حدود|is|of|around|max))?\\s*("+numberToken+")\\s*(الف|الاف|الفين|thousand|k)?(?=\\s|$|[.،؟?!])");
const budgetSignal=/ميزان|معايا|معاي|حد اقصي|budget|up to|no more than/;
const hasNegativeAmount=/مش (?:عايز|عاوز|محتاج|عايزة|اكتر من|اقل من|[0-9])|(?:ولا|\bor)\s+(?:[0-9]|خمسة|عشرة|five|ten)|(?:بين|from)\s+[0-9]+\s+(?:و|to|ل)\s*[0-9]+/;
export function budgetFromTurn(text:string):{specified:boolean;amount:number|null;clear?:boolean}{
 const q=saleText(text),m=q.match(budgetRE);
 if(/مش محدد ميزاني[ةه]|ميزاني[ةه] مفتوح[ةه]|ميزانيتي (?:لسه )?مش محدد[ةه]|مفيش ميزاني[ةه] محدد[ةه]|no (?:fixed )?budget/.test(q))return {specified:false,amount:null,clear:true};
 if(m){if(/^\s*(?:ريلز?|ساع[ةه]|ساعات|reels?|hours?)(?:\s|$)/.test(q.slice(m.index!+m[0].length)))return {specified:false,amount:null};const amount=val(m[1])*(m[2]?1000:1);return {specified:true,amount:Number.isSafeInteger(amount)&&amount>0&&amount<=1_000_000?amount:null}}
 if(/(?:معايا|معاي|ميزانيتي|budget)\s+الفين(?:\s|$)/.test(q))return {specified:true,amount:2000};
 if(/(?:معايا|معاي|ميزانيتي|budget)\s+الف(?:\s|$)/.test(q))return {specified:true,amount:1000};
 return {specified:budgetSignal.test(q),amount:null};
}
export function salesRequirements(turns:string[],service:SalesService):SalesRequirements{
 let quantity:number|null=null,intent:SalesIntent="session",budget:number|null=null,budgetSpecified=false,ambiguous=false,multiSession=false;
 for(const [i,raw] of turns.entries()){
  const q=saleText(raw),b=budgetFromTurn(raw);
  // "ميزانيتي كام" isn't a new hard cap; a newly stated but unclear cap
  // prevents guessing. A clear correction replaces the previous value.
  if(b.clear){budgetSpecified=false;budget=null}else if(b.specified){budgetSpecified=true;budget=b.amount}
  if(/(?:علي|على) (?:جلستين|مرتين|كذا جلس[ةه]|اكتر من جلس[ةه]|يومين)|(?:في|خلال) (?:جلستين|يومين)|(?:two|multiple|separate) (?:sessions|days)/.test(q))multiSession=true;
  if(/(?:جلسة|جلسه) واحدة|في نفس الجلس[ةه]|one session|single session/.test(q))multiSession=false;
  if(fractionalDuration(raw)){quantity=null;ambiguous=true;continue}
  const qt=turnQuantity(raw,service);
  if(!qt&&service==="reels"&&amountRE("ريلز?|reels?").test(q)&&amountRE("ساع[ةه]|ساعات|hours?|hrs?").test(q)){quantity=null;ambiguous=true;continue}
  if(hasNegativeAmount.test(q)&&qt){quantity=null;ambiguous=true;continue}
  if(qt){quantity=qt.quantity;intent=qt.intent;ambiguous=false}
  else if(/[0-9].*(?:ريلز?|ساع[ةه]|ساعات|reels?|hours?).*(?:ولا|or|و ).*[0-9]/.test(q)){quantity=null;ambiguous=true}
  else if(i>0&&quantity===null&&!budgetSpecified&&new RegExp("^"+countToken+"$").test(q)){
   const earlier=turns.slice(0,i).map(normalizeTurn).join(" ");
   if(!/ميزان|budget|معايا|معاي|بكام|سعر|price|cost|how much/.test(earlier)){quantity=val(q);intent=service==="reels"?"reels_count":"session"}
  }
 }
 if(multiSession&&intent==="reels_count")ambiguous=true;
 return {quantity,intent,budget,budgetSpecified,ambiguous,multiSession};
}
export function isAvailabilityQuestion(text:string){return !catalogueIntent(text)&&/متاح|فاضي|فاضية|فاضى|امتي|مواعيد|فيه وقت|availability|available|free slot|what time/i.test(normalizeTurn(text))}
export function isClosingRequest(text:string){if(/(?:مش|لسه مش|لا مش) (?:عايز|عاوز|محتاج|هحجز)|not ready|don.t want to book/.test(normalizeTurn(text)))return false;return /(?:عايز|عاوز|عايزة|محتاج|حابب|يلا|تمام|طيب|خلينا|هن|ه)\s*(?:احجز|نحجز|نأكد|ناكد|اكد|ندفع|ادفع)|^(?:احجزلي|احجز لي|احجز|نحجز|اكد|أكد|خلاص موافق|تمام هحجز|book it|let's book|ready to book|i want to book)$|^i want to book (?:[0-9]+|one|two|four|six) hours? of /i.test(normalizeTurn(text))}
export function requiresProof(text:string){return /ليه (?:اختاركم|اجيلكم|احجز عندكم|اصور عندكم)|ايه (?:اللي )?(?:يميزكم|بيميزكم|مميز عندكم)|اشوف (?:شغلكم|اعمالكم|شغل سابق)|عين[ةه] من الشغل|شغل سابق|اعمال سابق[ةه]|بورتفوليو|portfolio|why (?:choose you|book with you)|show me (?:your|previous) work/.test(normalizeTurn(text))}
