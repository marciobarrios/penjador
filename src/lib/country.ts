/** The four football countries of the UK are not ISO countries, but the browser knows them as regions. */
const HOME_NATIONS: Record<string, Record<string, string>> = {
  "gb-eng": { ca: "Anglaterra", es: "Inglaterra", en: "England" },
  "gb-sct": { ca: "Escòcia", es: "Escocia", en: "Scotland" },
  "gb-wls": { ca: "Gal·les", es: "Gales", en: "Wales" },
  "gb-nir": { ca: "Irlanda del Nord", es: "Irlanda del Norte", en: "Northern Ireland" },
};

export function countryName(code: string | null, locale: string): string {
  if (code === null) {
    return "";
  }
  const nation = HOME_NATIONS[code.toLowerCase()];
  if (nation !== undefined) {
    return nation[locale] ?? nation.en ?? code;
  }
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}
