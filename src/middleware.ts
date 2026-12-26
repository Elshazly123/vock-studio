import { NextRequest, NextResponse } from "next/server";
import { ADMIN_ORIGIN, PUBLIC_ORIGIN, adminHostAllowed, isAdminHost, isPrivateAdminPath } from "./lib/admin-host";
const robots = {"X-Robots-Tag":"noindex, nofollow","Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};
function privateResponse<T extends NextResponse>(response:T):T {
  for (const [key,value] of Object.entries(robots)) response.headers.set(key,value);
  return response;
}
export function middleware(request: NextRequest) {
  if (process.env.VERCEL_ENV !== "production") return NextResponse.next();
  const host = request.headers.get("host"), path = request.nextUrl.pathname;
  if (isPrivateAdminPath(path) && !adminHostAllowed(host)) return new NextResponse(null,{status:404,headers:robots});
  if (!isAdminHost(host)) return NextResponse.next();
  if (path === "/") return privateResponse(NextResponse.redirect(ADMIN_ORIGIN+"/admin",307));
  if (path === "/robots.txt") return new NextResponse("User-agent: *\nDisallow: /\n",{headers:{...robots,"Content-Type":"text/plain; charset=utf-8"}});
  if (request.method === "GET" && /^\/(book|quote|sets|pricing|services|en\/services|policy)(\/|$)/.test(path)) {
    const url = new URL(PUBLIC_ORIGIN); url.pathname=path; url.search=request.nextUrl.search;
    return privateResponse(NextResponse.redirect(url,307));
  }
  return privateResponse(NextResponse.next());
}
export const config={matcher:["/((?!_next/static|_next/image|favicon.ico).*)"]};
