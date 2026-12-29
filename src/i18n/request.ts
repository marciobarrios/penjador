import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { defaultLocale, isLocale, localeCookie, timeZone } from "./config";
import type { Locale } from "./config";
import { messages } from "./messages";

async function resolveLocale(): Promise<Locale> {
  const stored = (await cookies()).get(localeCookie)?.value;
  if (isLocale(stored)) {
    return stored;
  }
  const accepted = (await headers()).get("accept-language") ?? "";
  const preferred = accepted
    .split(",")
    .map((part) => part.trim().slice(0, 2).toLowerCase())
    .find((code) => isLocale(code));
  return isLocale(preferred) ? preferred : defaultLocale;
}

export default getRequestConfig(async () => {
  const locale = await resolveLocale();
  return { locale, timeZone, messages: messages[locale] };
});
