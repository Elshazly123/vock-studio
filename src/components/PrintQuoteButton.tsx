"use client";
export default function PrintQuoteButton(){
 return <><style>{`@media print{@page{size:A4;margin:12mm}body{background:white!important}body *{visibility:hidden}#vock-private-quote,#vock-private-quote *{visibility:visible}#vock-private-quote{position:absolute;inset:0;width:100%;max-width:none;background:white!important;color:black!important;border:0!important;margin:0!important;padding:0!important}#vock-private-quote form,#vock-private-quote .quote-print-control{display:none!important}#vock-private-quote tr{break-inside:avoid}}`}</style><button type="button" onClick={()=>window.print()} className="quote-print-control my-4 w-full rounded border border-orange-500 p-3">طباعة / حفظ PDF</button></>
}
