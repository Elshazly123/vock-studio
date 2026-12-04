// Fetch metadata is a browser-level deterrent, not DRM or an authentication mechanism.
// Do not reject clients that omit these headers (older browsers, media engines, crawlers).
export function allowPortfolioView(headers: Pick<Headers,"get">, kind:"image"|"video"){
 const site=headers.get("sec-fetch-site"),dest=headers.get("sec-fetch-dest"),mode=headers.get("sec-fetch-mode");
 if(site==="cross-site"||site==="same-site")return false;
 if(mode==="navigate"||dest==="document"||dest==="iframe"||dest==="object"||dest==="embed")return false;
 if(dest&&dest!=="empty"&&dest!==kind)return false;
 return true;
}
