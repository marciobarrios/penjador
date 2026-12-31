import type { KitKind } from "./domain";

/** Photos of shirts by their owners, listed by club, season and kind. Scripts may read it (robots.txt, December 2026). */
export const SHIRT_PAGES_SITE = "https://www.oldfootballshirts.com";

/** A shirt in a club's list. `path` is its page and `photo` a small picture, both on that site. */
export type ListedShirt = { path: string; photo: string; start: number; end: number; kind: KitKind };

/** The rest are training wear, reissues and women's teams. */
const KINDS: Record<string, KitKind> = {
  home: "home",
  away: "away",
  third: "third",
  goalkeeper: "goalkeeper",
  "cup shirt": "special",
  special: "special",
};

export function parseShirtPage(html: string): Array<ListedShirt> {
  return [...html.matchAll(/<li itemprop="associatedMedia"[\s\S]*?<\/li>/g)].flatMap(([item]) => {
    const path = /href="(\/en\/teams\/[^"]+-s\d+\.html)"/.exec(item)?.[1];
    const photo = /src="(\/img\/shirts\/[^"]+)"/.exec(item)?.[1];
    const years = /class="year">\s*(\d{4})(?:\s*-\s*(\d{4}))?/.exec(item);
    // "Away (3)": three people sent a photo of it.
    const kind = KINDS[/<br \/>\s*([^<(]+)/.exec(item)?.[1]?.trim().toLowerCase() ?? ""];
    if (path === undefined || photo === undefined || years === null || kind === undefined) {
      return [];
    }
    const start = Number(years[1]);
    return [{ path, photo, start, end: Number(years[2] ?? start), kind }];
  });
}

type Years = { start: number; end: number };

/** Further than this from the season the model read it is another shirt. */
const MARGIN = 3;
/** The years the catalogue has for the brands are much better, and only off by one. */
const RANGE_MARGIN = 1;
/** A photo of several years at once shows a whole collection. */
const LONGEST = 5;

const distance = ({ start, end }: Years, { start: from, end: to }: Years) => Math.max(from - end, start - to, 0);

/** The shirts of a list that could be the one in a photo, the likeliest first. */
export function candidates<T extends Years>(
  shirts: ReadonlyArray<T>,
  { season, range }: { season: number | null; range: Years | null },
  limit: number,
): Array<T> {
  const read = season === null ? null : { start: season, end: season + 1 };
  const window = range ?? read;
  if (window === null) {
    return [];
  }
  const margin = range === null ? MARGIN : RANGE_MARGIN;
  const far = (shirt: T) => (read === null ? 0 : distance(shirt, read));
  return shirts
    .filter((shirt) => shirt.end - shirt.start <= LONGEST && distance(shirt, window) <= margin)
    .toSorted((a, b) => far(a) - far(b))
    .slice(0, limit);
}
