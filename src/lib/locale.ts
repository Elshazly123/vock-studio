import { cookies,headers } from "next/headers";
import type { Locale } from "./i18n";
import {ROUTE_LOCALE_HEADER} from "./public-language";
export const LOCALE_COOKIE = "vock_locale";
export async function getLocale(): Promise<Locale> {
  const explicit=(await headers()).get(ROUTE_LOCALE_HEADER);
  if(explicit==="ar"||explicit==="en")return explicit;
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return value === "ar" ? "ar" : "en";
}
