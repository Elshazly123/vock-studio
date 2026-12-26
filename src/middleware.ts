import { NextRequest, NextResponse } from "next/server";
import { ADMIN_ORIGIN, PUBLIC_ORIGIN, adminHostAllowed, isAdminHost, isPrivateAdminPath } from "./lib/admin-host";
import {ROUTE_LOCALE_HEADER,explicitRouteLocale} from "./lib/public-language";
const robots = {"X-Robots-Tag":"noindex, nofollow","Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};
function privateResponse<T extends NextResponse>(response:T):T {
  for (const [key,value] of Object.entries(robots)) response.headers.set(key,value);
  return response;
}
export function middleware(request: NextRequest) {
  const host = request.headers.get("host"), path = request.nextUrl.pathname;
  const production=process.env.VERCEL_ENV==="production";
  // Ignore user-provided route language. Only stable public URLs may set it.
  const requestHeaders=new Headers(request.headers);
  requestHeaders.delete(ROUTE_LOCALE_HEADER);
  const explicit=explicitRouteLocale(path);
  if(explicit)requestHeaders.set(ROUTE_LOCALE_HEADER,explicit);
  const next=()=>NextResponse.next({request:{headers:requestHeaders}});
  if (production&&isPrivateAdminPath(path) && !adminHostAllowed(host)) return new NextResponse(null,{status:404,headers:robots});
  if (production&&isAdminHost(host)) {
    if (path === "/") return privateResponse(NextResponse.redirect(ADMIN_ORIGIN+"/admin",307));
    if (path === "/robots.txt") return new NextResponse("User-agent: *\nDisallow: /\n",{headers:{...robots,"Content-Type":"text/plain; charset=utf-8"}});
    if (request.method === "GET" && /^\/(?:ar(?:\/|$)|(?:book|quote|sets|pricing|services|en\/services|policy)(?:\/|$))/.test(path)&&!isPrivateAdminPath(path)) {
      const url = new URL(PUBLIC_ORIGIN); url.pathname=path; url.search=request.nextUrl.search;
      return privateResponse(NextResponse.redirect(url,307));
    }
    return privateResponse(next());
  }
  const response=next();
  // A deliberate document navigation into a localized URL carries the chosen
  // language into booking and other existing cookie-adaptive routes. Prefetches
  // never change user preferences.
  if(explicit&&request.method==="GET"&&request.headers.get("sec-fetch-dest")==="document"&&request.cookies.get("vock_locale")?.value!==explicit){
    response.cookies.set("vock_locale",explicit,{path:"/",maxAge:31536000,sameSite:"lax",secure:production});
  }
  if(/^\/(?:ar\/)?portfolio\/[a-z0-9-]+$/.test(path)&&request.nextUrl.searchParams.get("preview")==="1")return privateResponse(response);
  if(production&&host?.toLowerCase()!==new URL(PUBLIC_ORIGIN).hostname)response.headers.set("X-Robots-Tag","noindex, nofollow");
  return response;
}
export const config={matcher:["/((?!_next/static|_next/image|favicon.ico).*)"]};
