// All amounts are integer Egyptian piastres; calculations never use floating-point currency.
export type QuoteLine = { quantity: number; unitPrice: number };
export const QUOTE_TEMPLATES = ["customized", "official"] as const;
export type QuoteTemplate = (typeof QUOTE_TEMPLATES)[number];
export const PACKAGE_PRESETS = [
  {name:"Reels – 10 hours",standard:3180000,offer:1560000},
  {name:"Reels – 15 hours",standard:4770000,offer:1848000},
  {name:"Reels – 20 hours",standard:6360000,offer:2022000},
  {name:"Podcast – 10 hours",standard:4380000,offer:2142000},
  {name:"Podcast – 15 hours",standard:6570000,offer:2520000},
  {name:"Podcast – 20 hours",standard:8760000,offer:2754000},
  {name:"Reels – 40 hours",standard:7560000,offer:3235200},
  {name:"Podcast – 40 hours",standard:12200000,offer:4406400},
] as const;
function integer(n:number,min:number,max:number) {
  if (!Number.isSafeInteger(n)||n<min||n>max) throw new Error("Invalid quotation amount or quantity");
  return n;
}
export function calculateQuote(lines:QuoteLine[],discount:number,depositPercent:number) {
  if (!lines.length||lines.length>100) throw new Error("Invalid quotation lines");
  const subtotal=lines.reduce((sum,line)=>sum+integer(line.quantity,1,1000)*integer(line.unitPrice,0,100000000),0);
  integer(subtotal,0,1000000000);
  integer(discount,0,subtotal);
  integer(depositPercent,0,100);
  const total=subtotal-discount;
  const deposit=Math.round(total*depositPercent/100);
  return {subtotal,discount,total,deposit,balance:total-deposit};
}
export type QuoteStatus="draft"|"sent"|"viewed"|"accepted"|"expired"|"cancelled";
export function effectiveQuoteStatus(status:QuoteStatus,expiresAt:Date,now:Date):QuoteStatus {
  if (["accepted","cancelled","expired"].includes(status)) return status;
  if (status!=="draft" && expiresAt.getTime()<=now.getTime()) return "expired";
  return status;
}

export function walletQuoteName(w:{serviceKey:"reels"|"podcast";hours:number;validityDays:number}){
 return (w.serviceKey==="reels"?"Reels":"Podcast")+" – "+w.hours+" shooting hours · "+w.validityDays+" days validity from full payment";
}
