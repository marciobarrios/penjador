export const locales = ["ca", "es", "en"] as const;
export type Locale = (typeof locales)[number];
/** For visitors whose browser asks for none of the three. */
export const defaultLocale: Locale = "en";
export const localeCookie = "penjador_locale";
export const timeZone = "Europe/Madrid";

export function isLocale(value: string | undefined): value is Locale {
  return locales.some((locale) => locale === value);
}
