import type {Language,CustomerTopic} from "./ai-assistant-policy";
import type {Action} from "./ai-assistant-data";
import type {SalesIntent,SalesService} from "./sales-assistant-policy";
import type {SalesRequirements} from "./bulbul-sales-context";
import type {CatalogueIntent} from "./bulbul-conversation";
import type {ConversationReply} from "./bulbul-personality";

export type CatalogueChoice={
 id:string;service:SalesService;intent:Exclude<SalesIntent,"custom">;quantity:number;
 title:string;price:number;original:number|null;
};
const money=(n:number,l:Language)=>new Intl.NumberFormat(l==="ar"?"ar-EG":"en-EG",{maximumFractionDigits:2}).format(n)+(l==="ar"?" جنيه":" EGP");
const discounted=(c:CatalogueChoice)=>c.original!==null&&c.original>c.price;
const valid=(c:CatalogueChoice)=>Number.isFinite(c.price)&&c.price>=0&&c.price<=1_000_000&&Number.isSafeInteger(c.quantity)&&c.quantity>0;
const packageChoice=(c:CatalogueChoice)=>c.intent!=="session";
const diversity=(rows:CatalogueChoice[],limit=3)=>{
 const picked:CatalogueChoice[]=[];
 for(const row of rows)if(!picked.some(p=>p.service===row.service)){picked.push(row);if(picked.length===limit)return picked}
 for(const row of rows)if(!picked.some(p=>p.id===row.id)){picked.push(row);if(picked.length===limit)break}
 return picked;
};
export function catalogueDialogue(l:Language,intent:CatalogueIntent,topic:CustomerTopic,raw:CatalogueChoice[],req?:SalesRequirements,priorBudget:number|null=null):ConversationReply{
 const t=(a:string,b:string)=>l==="ar"?a:b,prefix=l==="ar"?"/ar":"";
 const pricing:Action={label:t("كل الأسعار والباقات","All pricing & packages"),href:prefix+"/pricing"+(topic==="catalog"?"":"?service="+encodeURIComponent(topic))+"#prices"};
 const quote:Action={label:t("اطلب عرض سعر مخصص","Request a custom quote"),href:prefix+"/pricing#custom",kind:"quote"};
 let rows=[...new Map(raw.filter(c=>valid(c)&&(topic==="catalog"||c.service===topic)).map(c=>[c.id,c])).values()];
 const done=(reply:string,actions:Action[]=[pricing]):ConversationReply=>({reply,actions,verified:[],deterministic:true});
 const line=(c:CatalogueChoice)=>"• "+c.title+": "+money(c.price,l)+(discounted(c)?t(" بدل "," instead of ")+money(c.original!,l):"")+(intent==="offers"&&priorBudget!==null&&c.price>priorBudget?t(" (فوق ميزانيتك)"," (over your budget)"):"");
 if(!rows.length)return done(t("مش لاقي أسعار مسجلة للاختيار ده في الكتالوج الحالي. نقدر نراجع عرض سعر مخصص مع الفريق.","No current catalogue prices are listed for that selection. The team can review a custom quote."),[quote,pricing]);
 if(intent==="offers"||intent==="packages"){
  if(req?.quantity&&!req.ambiguous)rows=rows.filter(c=>c.intent===req.intent&&c.quantity===req.quantity);
  if(req?.budgetSpecified&&req.budget===null)return done(t("إيه أقصى ميزانية عشان أطلعلك العروض المناسبة؟","What is your maximum budget so I can show suitable offers?"),[]);
  if(req?.budget!=null)rows=rows.filter(c=>c.price<=req.budget!);
  if(!rows.length)return done(t("مفيش عرض مسجل مطابق للعدد أو المدة والميزانية اللي طلبتها. نراجع عرض مخصص مع الفريق.","No listed offer matches your requested quantity, duration or budget. We can review a custom quote with the team."),[quote,pricing]);
  // Sale tiers are explicitly discounted only if the current published
  // original price exceeds the current price. Active contact packages are
  // packages, not automatically discounts or limited-time promotions.
  const sale=rows.filter(discounted);
  const packages=rows.filter(packageChoice).sort((a,b)=>a.price-b.price);
  const sessions=rows.filter(c=>!packageChoice(c)).sort((a,b)=>a.quantity-b.quantity||a.price-b.price);
  let picks:CatalogueChoice[],lead:string;
  if(intent==="offers"&&sale.length){
   // Prefer attainable starting prices over the biggest nominal discount.
   const ranked=sale.sort((a,b)=>a.price-b.price||(b.original!-b.price)-(a.original!-a.price));
   picks=diversity(ranked.concat(packages.filter(c=>!discounted(c)))).sort((a,b)=>a.price-b.price);
   lead=priorBudget!==null?t("دي عروض حالية، مرتبة بالأقل سعرًا مع توضيح اللي فوق ميزانيتك:","Current offers, lower prices first; options above your budget are marked:"):t("دي بعض العروض والباقات الحالية، من الأقل سعرًا:","Here are some current offers and packages, lower prices first:");
  }else if(packages.length){
   picks=diversity(packages);
   lead=intent==="offers"?t("مفيش خصم مؤكد مسجل للاختيار ده؛ دي الباقات الحالية:","No confirmed discount is listed for that selection; here are current packages:"):t("دي بعض الباقات الحالية:","Here are some current packages:");
  }else{
   picks=diversity(sale.length?sale:sessions);
   lead=intent==="offers"?t("مفيش تخفيض مسجل للاختيار ده؛ دي الأسعار الحالية:","No discount is listed for that selection; these are current rates:"):t("دي بعض الجلسات بالأسعار الحالية:","Here are some sessions at current prices:");
  }
  const terms=picks.some(packageChoice)?t("\nالباقات دي الحجز والدفع بتاعها مع الفريق.","\nContact packages are booked and paid through the team."):"";
  return done(lead+"\n"+picks.map(line).join("\n")+terms);
 }
 // Alternatives respect user-provided service, unit and budget, not claims
 // from previous assistant text. A changed duration/count is clearly optional.
 if(req?.budgetSpecified&&req.budget===null)return done(t("أقدر أطلعلك البدائل، بس عشان ما أرشحلكش حاجة فوق ميزانيتك، إيه الحد الأقصى؟","I can find alternatives. What is your maximum budget so I don't suggest something over it?"),[]);
 const budget=req?.budget??null;
 const affordable=rows.filter(c=>budget===null||c.price<=budget).sort((a,b)=>a.price-b.price);
 if(req?.quantity&&!req.ambiguous){
  const comparable=affordable.filter(c=>c.intent===req.intent&&c.quantity!==req.quantity)
    .sort((a,b)=>Math.abs(a.quantity-req.quantity!)-Math.abs(b.quantity-req.quantity!)||a.price-b.price);
  if(!comparable.length){
   const exact=affordable.filter(c=>c.intent===req.intent&&c.quantity===req.quantity);
   return done(exact.length?t("مفيش مدة أو عدد بديل بنفس نوع الطلب"+(budget===null?"":" داخل ميزانيتك")+". نقدر نراجع عرض مخصص مع الفريق.","There is no different quantity in the same format"+(budget===null?"":" within your budget")+". We can review a custom quote with the team."):t("مفيش بديل مطابق لنوع طلبك"+(budget===null?"":" داخل ميزانيتك")+". الأفضل نراجع عرض مخصص من غير ما نغيّر المطلوب عليك.","No alternative matches your requested format"+(budget===null?"":" within your budget")+". A custom quote avoids changing your requirements."),[quote,pricing]);
  }
  const picks=comparable.slice(0,2);
  const smaller=picks.some(c=>c.quantity<req.quantity!);
  const lead=budget!==null?t("دي بدائل لنفس نوع التصوير داخل ميزانيتك:","These are alternatives in the same format within your budget:"):t("لو مرن في العدد أو المدة، دي أقرب بدائل:","If you're flexible on quantity or duration, these are the closest alternatives:");
  const terms=t("\nده تغيير في "+(req.intent==="reels_count"?"عدد الريلز":"المدة")+" مش نفس طلبك. "+(picks.some(c=>c.quantity>req.quantity!)&&smaller?"أنهي أنسب ليك؟":smaller?"يناسبك تقلله؟":"يناسبك تزوده؟"),"\nThis changes your requested "+(req.intent==="reels_count"?"reel count":"duration")+". Would that work for you?");
  return done(lead+"\n"+picks.map(line).join("\n")+terms,[pricing,quote]);
 }
 if(!affordable.length)return done(t("مفيش بديل مسجل داخل ميزانيتك. نراجع عرض مخصص مع الفريق من غير وعد بخصم؟","No listed alternative fits your budget. Shall we review a custom quote without promising a discount?"),[quote,pricing]);
 const picks=diversity(affordable);
 if(picks.length===1&&budget!==null)return done(t("الاختيار المتاح داخل ميزانيتك","Within your budget")+"\n"+line(picks[0])+(packageChoice(picks[0])?t("\nالحجز والدفع مع الفريق.","\nBook and pay with the team."):""));
 return done(t("دي اختيارات تانية من الكتالوج"+(budget===null?"":" داخل ميزانيتك")+":","Here are other catalogue options"+(budget===null?"":" within your budget")+":")+"\n"+picks.map(line).join("\n")+t("\nأنهي اختيار أقرب لاحتياجك؟","\nWhich works best for you?"));
}

export function budgetAdvice(l:Language,request:import("./sales-assistant-policy").RecommendationInput,rows:CatalogueChoice[]):string|null{
 const {service,intent,quantity,budget}=request;
 if(budget===null||intent==="custom")return null;
 const options=rows.filter(c=>valid(c)&&c.intent===intent&&c.service===service);
 const exact=options.filter(c=>c.quantity===quantity).sort((a,b)=>a.price-b.price)[0];
 if(exact&&exact.price<=budget)return null;
 const smaller=options.filter(c=>c.quantity<quantity&&c.price<=budget).sort((a,b)=>b.quantity-a.quantity||a.price-b.price)[0];
 const ar=l==="ar";
 const first=exact?(exact.title+" "+money(exact.price,l)+(ar?"، أعلى من ميزانيتك بـ ":" exceeds your budget by ")+money(exact.price-budget,l)+"."):(ar?"مش لاقي سعر مسجل لنفس الطلب بالضبط.":"No exact price is listed for this request.");
 if(!smaller)return first+(ar?" تحب تطلب عرض مخصص؟":" Request a custom quote?");
 return first+"\n"+(ar?"لو ينفع نقلل "+(intent==="reels_count"?"العدد":"المدة")+"، فيه ":"If a smaller option works, ")+smaller.title+(ar?" بـ ":" for ")+money(smaller.price,l)+(ar?". يناسبك؟":". Would that work?");
}
