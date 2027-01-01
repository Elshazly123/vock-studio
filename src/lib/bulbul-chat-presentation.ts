// Presentation only: never modify conversation history or discard a qualification.
export function compactMessage(content:string,owner:boolean,requestedDetail:boolean){
 if(requestedDetail||content.length<(owner?260:220))return {lead:content,rest:""};
 // For customer transactions expose every price, exclusion and booking condition.
 // Only collapse extended narrative advice, not itemized prices or terms.
 if(!owner&&/[0-9٠-٩۰-۹]|جنيه|سعر|خصم|عربون|دفع|حجز|توافر|شامل|يشمل|شرط|متاح|EGP|price|discount|deposit|payment|book|availab|includ|condition/i.test(content))
  return {lead:content,rest:""};
 const boundaries=[...content.matchAll(/(?:\n\s*\n|\n|[.!?؟…]\s+)/g)].map(m=>m.index!+m[0].length);
 const limit=owner?220:170;
 const end=boundaries.filter(i=>i>=45&&i<=limit).at(-1)??boundaries.find(i=>i>=45&&i<=limit+60);
 if(!end||content.length-end<65)return {lead:content,rest:""};
 return {lead:content.slice(0,end).trimEnd(),rest:content.slice(end).trimStart()};
}
export function explicitChatDetail(text:string){
 return /تفاصيل|بالتفصيل|كل (?:الاسعار|الأسعار|الباقات)|اشرح|إشرح|تحليل كامل|عرفن[يى].{0,15}اكتر|عرّفن[يى].{0,15}أكتر|compare|details?|explain|full (?:analysis|report)|more about/i.test(text);
}
export function compactVerifiedFact(f:{label:string;value:string},reply:string){
 const units=f.value.split(" · ");
 const price=units[0]??"";
 // Only suppress the catalogue title/price if both already appear verbatim.
 const monetary=/^[\d٠-٩۰-۹,.،٬٫\s\u200e\u200f\u061c]+\s*(?:جنيه|EGP)$/i.test(price);
 if(!monetary)return {headline:f.label,price:f.value,terms:[],details:[]};
 const duplicate=reply.includes(f.label)&&reply.includes(price);
 const terms=units.slice(1).filter(s=>/^(عربون متوقع|متبقي|Estimated deposit|Balance):/i.test(s));
 const details=units.slice(1).filter(s=>!terms.includes(s)&&s.trim());
 return {headline:duplicate?"":f.label,price:duplicate?"":price,terms,details};
}
