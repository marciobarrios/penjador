import type { KitKind } from "./domain";
import { normalize } from "./normalize";

/** How people call each kit, in the three languages. */
const KIND_WORDS = new Map<string, KitKind>([
  ...["home", "local", "titular", "primera"].map((word) => [word, "home"] as const),
  ...["away", "visitante", "visitant", "segunda", "segona"].map((word) => [word, "away"] as const),
  ...["third", "tercera"].map((word) => [word, "third"] as const),
  ...["goalkeeper", "portero", "porter"].map((word) => [word, "goalkeeper"] as const),
]);

export type Search = {
  words: Array<string>;
  /** A year alone is any season it belongs to: 1999 is 1998-99 and 1999-00. */
  year: number | null;
  /** The year a whole season starts, when it was written like that: "1998-99" or "98/99". */
  season: number | null;
  kind: KitKind | null;
};

function seasonIn(text: string): { start: number; written: string } | null {
  const [found] = text.matchAll(/(?<!\S)((?:19|20)?\d\d) ((?:19|20)?\d\d)(?!\S)/g);
  if (found === undefined) {
    return null;
  }
  const [written, from, to] = found;
  const first = Number(from);
  const start = from.length === 4 ? first : first + (first < 50 ? 2000 : 1900);
  return (start + 1) % (to.length === 4 ? 10_000 : 100) === Number(to) ? { start, written } : null;
}

/** A search such as "barça 1992 kappa" or "Juventus 98/99 away", taken apart. */
export function readSearch(text: string): Search {
  const clean = normalize(text);
  const season = seasonIn(clean);
  const all = (season === null ? clean : clean.replace(season.written, " ")).split(" ").filter(Boolean);
  const year = season === null ? all.find((word) => /^(19|20)\d\d$/.test(word)) : undefined;
  const named = all.filter((word) => word !== year);
  const kindWord = named.length > 1 ? named.find((word) => KIND_WORDS.has(word)) : undefined;
  return {
    words: named.filter((word) => word !== kindWord).slice(0, 6),
    year: year === undefined ? null : Number(year),
    season: season?.start ?? null,
    kind: kindWord === undefined ? null : (KIND_WORDS.get(kindWord) ?? null),
  };
}
