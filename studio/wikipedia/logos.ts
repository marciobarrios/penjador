/** Which logos of the library a shirt had. Free drawings are often of today's logo: then it says so. */
import { pieceNames, readPiece } from "../files.ts";
import type { Logo, Logos } from "./draft.ts";

interface Entry {
  piece: string;
  /** The years it is right for. Outside them it is still used, with a note. */
  years?: readonly [number, number];
  /** It keeps its own colours. */
  colored?: boolean;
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
  Umbro: [{ piece: "makers/umbro", years: [1980, 2002] }],
  Puma: [{ piece: "makers/puma", years: [1980, 9999] }],
  Kappa: [{ piece: "makers/kappa-omini" }],
  Hummel: [{ piece: "makers/hummel", years: [1980, 9999] }],
  Reebok: [{ piece: "makers/reebok", years: [1993, 9999] }],
  Asics: [{ piece: "makers/asics-1977", years: [1977, 1991] }],
  Fila: [{ piece: "makers/fila" }],
  Macron: [{ piece: "makers/macron", years: [2010, 9999] }],
  Errea: [{ piece: "makers/errea", years: [1995, 9999] }],
  Admiral: [{ piece: "makers/admiral" }],
  Patrick: [{ piece: "makers/patrick" }],
  "Le Coq Sportif": [{ piece: "makers/le-coq-sportif", years: [2010, 9999] }],
  Lotto: [{ piece: "makers/lotto" }],
};

const SPONSORS: Record<string, Entry> = {
  "Sharp Electronics": { piece: "sponsors/sharp" },
  JVC: { piece: "sponsors/jvc" },
  Hitachi: { piece: "sponsors/hitachi" },
  Commodore: { piece: "sponsors/commodore" },
  Brother: { piece: "sponsors/brother" },
  Voiello: { piece: "sponsors/voiello" },
  TDK: { piece: "sponsors/tdk" },
  Barilla: { piece: "sponsors/barilla" },
  "VIAG Interkom": { piece: "sponsors/viag-interkom" },
  "s.Oliver": { piece: "sponsors/s-oliver" },
  Toyota: { piece: "sponsors/toyota" },
  LG: { piece: "sponsors/lg", colored: true },
  Revigrés: { piece: "sponsors/revigres" },
  Debitel: { piece: "sponsors/debitel" },
  Parmalat: { piece: "sponsors/parmalat" },
  Volkswagen: { piece: "sponsors/volkswagen", years: [2019, 9999] },
  NTL: { piece: "sponsors/ntl" },
};

const CRESTS: Record<string, ReadonlyArray<Entry>> = {
  "fc-barcelona": [{ piece: "crests/barcelona-1992", years: [1974, 2002] }],
  "manchester-united": [{ piece: "crests/manchester-united-1992", years: [1973, 1998] }],
  arsenal: [{ piece: "crests/arsenal-1991", years: [1990, 1994] }],
  "afc-ajax": [{ piece: "crests/ajax-1990", years: [1990, 2025] }],
  // Free drawings of today's crests. The years are those since which they have hardly changed, as far as we know.
  "ac-milan": [{ piece: "crests/ac-milan", years: [1998, 9999] }],
  "ss-lazio": [{ piece: "crests/ss-lazio", years: [1993, 9999] }],
  "borussia-dortmund": [{ piece: "crests/borussia-dortmund", years: [1993, 9999] }],
  "bologna-fc-1909": [{ piece: "crests/bologna", years: [2005, 9999] }],
  "vfb-stuttgart": [{ piece: "crests/vfb-stuttgart", years: [2014, 9999] }],
  "besiktas-j-k": [{ piece: "crests/besiktas", years: [2010, 9999] }],
  "udinese-calcio": [{ piece: "crests/udinese", years: [2010, 9999] }],
  "se-palmeiras": [{ piece: "crests/palmeiras", years: [2012, 9999] }],
  "atalanta-bc": [{ piece: "crests/atalanta", years: [1993, 9999] }],
  "newcastle-united": [{ piece: "crests/newcastle-united-1995", years: [1988, 2100] }],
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
    ...(right(entry) ? null : { note: `The ${kind === "maker" ? "logo of the maker" : kind} is from other years.` }),
  };
}

export async function logosOf(club: string, year: number, maker: string, sponsor: string | null): Promise<Logos> {
  const found = sponsor === null ? undefined : SPONSORS[sponsor];
  return {
    maker: await logo("maker", MAKERS[maker] ?? [], year),
    sponsor: await logo("sponsor", found === undefined ? [] : [found], year),
    crest: await logo("crest", CRESTS[club] ?? [], year),
  };
}
