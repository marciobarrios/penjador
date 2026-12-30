/** Which logos of the library a shirt had. Free drawings are often of today's logo: then it says so. */
import { pieceNames, readPiece } from "../files.ts";
import type { Logo, Logos } from "./draft.ts";

interface Entry {
  piece: string;
  /** The years it is right for. Outside them it is still used, with a note. */
  years?: readonly [number, number];
  /** It keeps its own colours. */
  colored?: boolean;
  /** The one colour it had on the shirt. Without it, one that can be read is chosen. */
  color?: string;
  /** How tall it can be, for those that are not wide. */
  height?: number;
}

const ALWAYS = [0, 9999] as const;

const MAKERS: Record<string, ReadonlyArray<Entry>> = {
  Adidas: [
    { piece: "makers/adidas-trefoil-word", years: [1972, 1990] },
    { piece: "makers/adidas-word", years: [1991, 1996] },
    { piece: "makers/adidas-bars", years: [1997, 2004] },
  ],
  Nike: [
    { piece: "makers/nike-word", years: [1978, 1995] },
    { piece: "makers/nike", years: [1996, 9999] },
  ],
  Umbro: [
    { piece: "makers/umbro-1980", years: [1976, 1991] },
    { piece: "makers/umbro", years: [1992, 2002] },
  ],
  Puma: [
    { piece: "makers/puma-1998", years: [1998, 2000] },
    { piece: "makers/puma-cat", years: [2001, 2004] },
    { piece: "makers/puma", years: [1980, 9999] },
  ],
  Kappa: [
    { piece: "makers/kappa-1984", years: [1984, 1991] },
    { piece: "makers/kappa-1994", years: [1994, 1999] },
    { piece: "makers/kappa-omini" },
  ],
  Hummel: [
    { piece: "makers/hummel-1985", years: [1985, 1992] },
    { piece: "makers/hummel-word", years: [1993, 1998] },
    { piece: "makers/hummel", years: [1980, 9999] },
  ],
  Reebok: [
    { piece: "makers/reebok-word", years: [2000, 2002] },
    { piece: "makers/reebok", years: [1993, 9999] },
  ],
  Asics: [{ piece: "makers/asics", years: [1977, 2002] }],
  Fila: [{ piece: "makers/fila" }],
  Macron: [
    { piece: "makers/macron-2001", years: [2000, 2004] },
    { piece: "makers/macron", years: [2010, 9999] },
  ],
  Errea: [{ piece: "makers/errea", years: [1994, 9999] }],
  Admiral: [{ piece: "makers/admiral" }],
  Patrick: [{ piece: "makers/patrick-1985", years: [1984, 2000] }, { piece: "makers/patrick" }],
  "Le Coq Sportif": [
    { piece: "makers/le-coq-sportif-triangle", years: [1975, 2009] },
    { piece: "makers/le-coq-sportif", years: [2010, 9999] },
  ],
  Lotto: [{ piece: "makers/lotto" }],
  Bukta: [{ piece: "makers/bukta", years: [1990, 1993] }],
  Ennerre: [{ piece: "makers/ennerre", colored: true }],
  Meyba: [{ piece: "makers/meyba", years: [1982, 1992], colored: true }],
  Mecsport: [{ piece: "makers/mec-sport", colored: true }],
  Osca: [{ piece: "makers/osca", years: [1981, 1984] }],
};

/** The colours are those of the home shirts of the drafts. FNAC is the Portuguese maker of air conditioning. */
const SPONSORS: Record<string, ReadonlyArray<Entry>> = {
  "Sharp Electronics": [{ piece: "sponsors/sharp" }],
  JVC: [{ piece: "sponsors/jvc" }],
  Hitachi: [{ piece: "sponsors/hitachi" }],
  Commodore: [{ piece: "sponsors/commodore-1984" }],
  Brother: [{ piece: "sponsors/brother" }],
  Voiello: [{ piece: "sponsors/voiello-1990" }],
  TDK: [{ piece: "sponsors/tdk-1982" }],
  Barilla: [{ piece: "sponsors/barilla-word" }],
  "VIAG Interkom": [{ piece: "sponsors/viag-interkom", colored: true }],
  "s.Oliver": [{ piece: "sponsors/s-oliver" }],
  Toyota: [{ piece: "sponsors/toyota-word" }],
  LG: [{ piece: "sponsors/lg-white", colored: true }],
  Revigrés: [{ piece: "sponsors/revigres-1994", color: "#1f2f9c" }],
  Debitel: [{ piece: "sponsors/debitel" }],
  Parmalat: [{ piece: "sponsors/parmalat-1993", colored: true }],
  Volkswagen: [
    { piece: "sponsors/volkswagen-1995", years: [1995, 2011], colored: true, height: 110 },
    { piece: "sponsors/volkswagen", years: [2019, 9999] },
  ],
  NTL: [{ piece: "sponsors/ntl-1999", colored: true }],
  "Seward Cars": [{ piece: "sponsors/seward", colored: true, height: 120 }],
  Somet: [{ piece: "sponsors/somet", color: "#fbfbfb", height: 115 }],
  Idea: [{ piece: "sponsors/idea", colored: true }],
  "Area Banca": [{ piece: "sponsors/area-banca", color: "#fbfbfb" }],
  Sandtex: [{ piece: "sponsors/sandtex", colored: true }],
  "Pecorino Sardo": [{ piece: "sponsors/pecorino-sardo", color: "#fbfbfb", height: 125 }],
  "Stad Rotterdam Verzekeringen": [{ piece: "sponsors/stad-rotterdam", color: "#171717", height: 115 }],
  Misura: [{ piece: "sponsors/misura", colored: true }],
  UPIM: [{ piece: "sponsors/upim", colored: true, height: 110 }],
  "ING Direct": [{ piece: "sponsors/ing-direct", color: "#fbfbfb", height: 150 }],
  "Greenall's Beers": [{ piece: "sponsors/greenalls", colored: true }],
  Shipstones: [{ piece: "sponsors/shipstones", color: "#fbfbfb", height: 115 }],
  "Khalifa Airways": [{ piece: "sponsors/khalifa-airways", color: "#4fa6c4", height: 185 }],
  Pathé: [{ piece: "sponsors/pathe", colored: true, height: 165 }],
  "McEwan's Lager": [{ piece: "sponsors/mcewans-lager", color: "#fbfbfb", height: 110 }],
  "Reny Picot": [{ piece: "sponsors/reny-picot", colored: true }],
  FNAC: [{ piece: "sponsors/fnac-portugal", color: "#fbfbfb", height: 115 }],
  "Draper Tools": [{ piece: "sponsors/draper-tools", color: "#fbfbfb", height: 95 }],
  "Banca di Roma": [{ piece: "sponsors/banca-di-roma", color: "#141b30", height: 115 }],
  "Cristal Tiles": [{ piece: "sponsors/cristal-tiles", colored: true, height: 125 }],
  "Vaux Breweries": [{ piece: "sponsors/vaux", colored: true }],
  "South Wales Evening Post": [{ piece: "sponsors/evening-post", colored: true }],
  Holsten: [{ piece: "sponsors/holsten", color: "#1a2140" }],
  "Millionaire Market": [{ piece: "sponsors/millionaire-market", colored: true, height: 125 }],
  "Terra Mítica": [{ piece: "sponsors/terra-mitica", colored: true }],
  RCI: [{ piece: "sponsors/rci", height: 130 }],
  Goodyear: [{ piece: "sponsors/goodyear", color: "#171717" }],
  Beko: [{ piece: "sponsors/beko", color: "#171717" }],
};

/**
 * The years are those in which each season starts, from dated crests in Wikipedia and in a history of crests. The ones
 * that end in 9999 have hardly changed since, as far as we know. The first of each club is the version seen in photos of
 * the shirts: the years around the one of the photo are a guess.
 */
const CRESTS: Record<string, ReadonlyArray<Entry>> = {
  "ac-milan": [
    { piece: "crests/gold-star", years: [1982, 1985] },
    { piece: "crests/ac-milan-1979", years: [1979, 1985] },
    { piece: "crests/ac-milan", years: [1998, 9999] },
  ],
  "acf-fiorentina": [{ piece: "crests/fiorentina-1992", years: [1992, 2001] }],
  "afc-ajax": [
    { piece: "crests/ajax-1928", years: [1928, 1989] },
    { piece: "crests/ajax-1990", years: [1990, 2025] },
  ],
  "afc-bournemouth": [{ piece: "crests/bournemouth-1994", years: [1994, 2012] }],
  arsenal: [
    { piece: "crests/arsenal-1978", years: [1978, 1989] },
    { piece: "crests/arsenal-1991", years: [1990, 1994] },
  ],
  "as-roma": [
    { piece: "crests/coccarda-italia", years: [1991, 1991] },
    { piece: "crests/roma-1979", years: [1979, 1996] },
  ],
  "aston-villa": [{ piece: "crests/aston-villa-1973", years: [1973, 1991] }],
  "atalanta-bc": [
    { piece: "crests/atalanta-1993", years: [1993, 1999] },
    { piece: "crests/atalanta", years: [1993, 9999] },
  ],
  "athletic-club": [{ piece: "crests/athletic-club-1995", years: [1995, 9999] }],
  "atletico-madrid": [{ piece: "crests/atletico-madrid-1947", years: [1947, 2016] }],
  "besiktas-j-k": [
    { piece: "crests/besiktas-2002", years: [2002, 2002] },
    { piece: "crests/besiktas", years: [2000, 9999] },
  ],
  "bologna-fc-1909": [
    { piece: "crests/bologna-1993", years: [1993, 2017] },
    { piece: "crests/bologna", years: [2018, 9999] },
  ],
  "borussia-dortmund": [{ piece: "crests/borussia-dortmund", years: [1993, 9999] }],
  "brighton-and-hove-albion": [
    { piece: "crests/brighton-and-hove-albion-1994", years: [1994, 1997] },
    { piece: "crests/brighton-and-hove-albion-1980", years: [1980, 1997] },
  ],
  "cagliari-calcio": [
    { piece: "crests/cagliari-1994", years: [1994, 1995] },
    { piece: "crests/cagliari-1993", years: [1993, 1995] },
  ],
  celtic: [
    { piece: "crests/celtic-1999", years: [1999, 1999] },
    { piece: "crests/celtic-1995", years: [1995, 9999] },
  ],
  "cr-flamengo": [
    { piece: "crests/flamengo-1981", years: [1981, 1986] },
    { piece: "crests/flamengo-monogram", years: [1980, 9999] },
  ],
  "eintracht-frankfurt": [{ piece: "crests/eintracht-frankfurt-1998", years: [1998, 9999] }],
  "fc-barcelona": [
    { piece: "crests/barcelona-1974", years: [1974, 1991] },
    { piece: "crests/barcelona-1992", years: [1974, 2002] },
  ],
  "fc-bayern-munich": [{ piece: "crests/bayern-munich-1954", years: [1954, 1995] }],
  "fc-porto": [{ piece: "crests/porto-1922", years: [1922, 9999] }],
  feyenoord: [{ piece: "crests/feyenoord-1997", years: [1997, 2008] }],
  fulham: [{ piece: "crests/fulham-1982", years: [1982, 1983] }],
  "inter-milan": [
    { piece: "crests/gold-star", years: [1984, 1987] },
    { piece: "crests/inter-1979", years: [1979, 1987] },
  ],
  "juventus-fc": [
    { piece: "crests/juventus-stars", years: [1991, 1991] },
    { piece: "crests/juventus-1989", years: [1989, 2003] },
  ],
  "leicester-city": [{ piece: "crests/leicester-city-2002", years: [2002, 2008] }],
  "lille-osc": [{ piece: "crests/lille-1997", years: [1997, 2001] }],
  "manchester-city": [{ piece: "crests/manchester-city-1981", years: [1981, 1996] }],
  "manchester-united": [
    { piece: "crests/manchester-united-1994", years: [1994, 1995] },
    { piece: "crests/manchester-united-1992", years: [1973, 1998] },
  ],
  "newcastle-united": [
    { piece: "crests/newcastle-united-1987", years: [1987, 1987] },
    { piece: "crests/newcastle-united-1983", years: [1983, 1987] },
    { piece: "crests/newcastle-united-1995", years: [1988, 2100] },
  ],
  "nottingham-forest": [
    { piece: "crests/nottingham-forest-1992", years: [1992, 1993] },
    { piece: "crests/nottingham-forest-1974", years: [1974, 9999] },
  ],
  "olympique-de-marseille": [{ piece: "crests/olympique-de-marseille-1993", years: [1993, 2003] }],
  "olympique-lyonnais": [{ piece: "crests/olympique-lyonnais-1996", years: [1996, 2005] }],
  rangers: [
    { piece: "crests/rangers-monogram", years: [1994, 1995] },
    { piece: "crests/rangers-1990", years: [1990, 1994] },
  ],
  "real-madrid": [
    { piece: "crests/real-madrid-1987", years: [1987, 1989] },
    { piece: "crests/real-madrid-1941", years: [1941, 2000] },
  ],
  "s-l-benfica": [{ piece: "crests/benfica-1930", years: [1930, 1998] }],
  "se-palmeiras": [{ piece: "crests/palmeiras", years: [1993, 9999] }],
  southampton: [
    { piece: "crests/southampton-1985", years: [1985, 1985] },
    { piece: "crests/southampton-1974", years: [1974, 1994] },
  ],
  "ss-lazio": [
    { piece: "crests/ss-lazio-1993", years: [1993, 1997] },
    { piece: "crests/ss-lazio", years: [1993, 9999] },
  ],
  "ssc-napoli": [{ piece: "crests/napoli-1980", years: [1980, 2001] }],
  "stoke-city": [{ piece: "crests/stoke-city-1977", years: [1977, 2002] }],
  sunderland: [
    { piece: "crests/sunderland-1991", years: [1991, 1993] },
    { piece: "crests/sunderland-1972", years: [1972, 1996] },
  ],
  "swansea-city": [{ piece: "crests/swansea-city-1992", years: [1992, 1997] }],
  "tottenham-hotspur": [
    { piece: "crests/tottenham-hotspur-1990", years: [1989, 1990] },
    { piece: "crests/tottenham-hotspur-1983", years: [1983, 2005] },
  ],
  "udinese-calcio": [
    { piece: "crests/udinese-1996", years: [1996, 1996] },
    { piece: "crests/udinese-1995", years: [1995, 2009] },
    { piece: "crests/udinese", years: [2010, 9999] },
  ],
  valencia: [{ piece: "crests/valencia-2001", years: [2001, 2008] }],
  "vfb-stuttgart": [
    { piece: "crests/vfb-stuttgart-1994", years: [1994, 2013] },
    { piece: "crests/vfb-stuttgart", years: [2014, 9999] },
  ],
  "vfl-wolfsburg": [{ piece: "crests/wolfsburg-1998", years: [1998, 2001] }],
  watford: [
    { piece: "crests/watford-1991", years: [1991, 1991] },
    { piece: "crests/watford-1982", years: [1982, 1999] },
  ],
  "wolverhampton-wanderers": [
    { piece: "crests/wolverhampton-wanderers-1991", years: [1991, 1991] },
    { piece: "crests/wolverhampton-wanderers-1988", years: [1988, 1992] },
  ],
};

async function logo(
  kind: "maker" | "sponsor" | "crest",
  entries: ReadonlyArray<Entry>,
  year: number,
): Promise<Logo | null> {
  const right = (entry: Entry): boolean => {
    const [from, to] = entry.years ?? ALWAYS;
    return from <= year && year <= to;
  };
  const names = await pieceNames();
  const drawn = entries.filter((one) => names.has(one.piece));
  const entry = drawn.find(right) ?? drawn[0];
  if (entry === undefined) {
    return null;
  }
  const [, , width, height] = (await readPiece(entry.piece)).box;
  return {
    piece: entry.piece,
    ratio: width / height,
    plain: kind !== "crest" && entry.colored !== true,
    ...(entry.color === undefined ? null : { color: entry.color }),
    ...(entry.height === undefined ? null : { height: entry.height }),
    ...(right(entry) ? null : { note: `The ${kind === "maker" ? "logo of the maker" : kind} is from other years.` }),
  };
}

export async function logosOf(club: string, year: number, maker: string, sponsor: string | null): Promise<Logos> {
  return {
    maker: await logo("maker", MAKERS[maker] ?? [], year),
    sponsor: await logo("sponsor", sponsor === null ? [] : (SPONSORS[sponsor] ?? []), year),
    crest: await logo("crest", CRESTS[club] ?? [], year),
  };
}
