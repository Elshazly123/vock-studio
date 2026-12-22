// Browser-safe credential parsing: accept common Egyptian phone formats and the
// standalone code or the VOCK message containing exactly one full code.
function clean(value:unknown,max:number){
 if(typeof value!=="string"||value.length>max)return null;
 return value.normalize("NFKC").replace(/[\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g,"")
  .replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c<="٩"?0x660:0x6f0))).trim();
}
export function normalizeWalletCode(input:unknown){
 const v=clean(input,2000)?.toUpperCase().replace(/[‐‑‒–—−]/g,"-");
 if(!v)return null;
 if(/^[0-9A-F]{32}$/.test(v))return "VK-"+v;
 const matches=[...v.matchAll(/(?<![A-Z0-9])VK\s*-?\s*([0-9A-F]{32})(?![A-Z0-9])/g)];
 return matches.length===1?"VK-"+matches[0][1]:null;
}
export function normalizeWalletPhone(input:unknown){
 let v=clean(input,100)?.replace(/[\s()\-]/g,"");
 if(!v)return null;
 if(v.startsWith("+20"))v="0"+v.slice(3);
 else if(v.startsWith("0020"))v="0"+v.slice(4);
 else if(v.startsWith("20")&&v.length===12)v="0"+v.slice(2);
 else if(/^1[0125][0-9]{8}$/.test(v))v="0"+v;
 return /^01[0125][0-9]{8}$/.test(v)?v:null;
}
