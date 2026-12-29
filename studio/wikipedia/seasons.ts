/**
 * The kit drawings of old seasons in English Wikipedia: "1994–95 FC Barcelona season" has an infobox that names the
 * pictures of its shirts, all of them small drawings in Wikimedia Commons.
 */
import { cachedRequest, chunks, parseJson } from "../../scripts/fetch-clubs.ts";
import type { ClubRecord } from "../../scripts/fetch-clubs.ts";

const API = "https://en.wikipedia.org/w/api.php";
/** Leagues played within one year, whose articles are called "1998 … season". */
const CALENDAR = new Set([
  "BR",
  "US",
  "JP",
  "SE",
  "NO",
  "FI",
  "IE",
  "IS",
  "KR",
  "CN",
  "UY",
  "CL",
  "CO",
  "PE",
  "PY",
  "EC",
]);

export interface Drawing {
  /** The names of its pictures, as in Kit_body_barcelona9295h.png. Empty: a plain colour. */
  body: string;
  leftArm: string;
  rightArm: string;
  bodyColor: string;
  leftArmColor: string;
  rightArmColor: string;
}

export interface SeasonKit {
  club: ClubRecord;
  /** The year it starts. */
  year: number;
  /** 1994-95, or 1998 when the season is a calendar year. */
  season: string;
  article: string;
  url: string;
  drawing: Drawing;
}

export const seasonTitle = (article: string, year: number, calendar: boolean): string => {
  const end = year === 1999 ? "2000" : String((year + 1) % 100).padStart(2, "0");
  return calendar ? `${year} ${article} season` : `${year}–${end} ${article} season`;
};

const colorOf = (value: string | undefined): string => {
  const text = (value ?? "").replace("#", "").trim().toLowerCase();
  if (/^[\da-f]{3}$/.test(text)) {
    return `#${text.replaceAll(/./g, "$&$&")}`;
  }
  return /^[\da-f]{6}$/.test(text) ? `#${text}` : "#ffffff";
};

/** The first shirt of an article: its home shirt, or null when the article says nothing about it. */
export function firstDrawing(wikitext: string): Drawing | null {
  const clean = wikitext.replaceAll(/<!--[\s\S]*?-->/g, "").replaceAll(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, "");
  const value = (name: string): string | undefined =>
    new RegExp(String.raw`\|[ \t]*${name}[ \t]*=[ \t]*([^|}\n]*)`, "i").exec(clean)?.[1]?.trim();
  const body = value("pattern_b1") ?? "";
  const color = value("body1") ?? "";
  if (body === "" && color === "") {
    return null;
  }
  return {
    body,
    leftArm: value("pattern_la1") ?? "",
    rightArm: value("pattern_ra1") ?? "",
    bodyColor: colorOf(color),
    leftArmColor: colorOf(value("leftarm1")),
    rightArmColor: colorOf(value("rightarm1")),
  };
}

interface Answer {
  continue?: Record<string, string>;
  query?: {
    normalized?: Array<{ from: string; to: string }>;
    redirects?: Array<{ from: string; to: string }>;
    pages?: Array<{ title: string; revisions?: Array<{ revid: number; slots: { main: { content?: string } } }> }>;
  };
}

interface Wanted {
  club: ClubRecord;
  year: number;
  calendar: boolean;
}

/** All the seasons of these clubs whose article draws the home shirt. */
export async function seasonKits(
  clubs: ReadonlyArray<ClubRecord>,
  years: readonly [number, number],
  log: (line: string) => void,
): Promise<Array<SeasonKit>> {
  const wanted = new Map<string, Wanted>();
  for (const club of clubs) {
    const article = decodeURIComponent(club.wikipedia_url?.split("/wiki/")[1] ?? "").replaceAll("_", " ");
    const calendar = CALENDAR.has(club.country ?? "");
    for (let year = years[0]; article !== "" && year <= years[1]; year += 1) {
      wanted.set(seasonTitle(article, year, calendar), { club, year, calendar });
    }
  }
  const found: Array<SeasonKit> = [];
  const batches = chunks([...wanted.keys()], 50);
  for (const [index, batch] of batches.entries()) {
    const from = new Map<string, string>();
    let next: Record<string, string> | undefined = {};
    while (next) {
      const answer: Answer = parseJson<Answer>(
        // oxlint-disable-next-line no-await-in-loop -- one at a time, as Wikipedia asks
        await cachedRequest(API, {
          action: "query",
          format: "json",
          formatversion: "2",
          titles: batch.join("|"),
          redirects: "1",
          prop: "revisions",
          rvprop: "ids|content",
          rvslots: "main",
          ...next,
        }),
      );
      for (const move of [...(answer.query?.normalized ?? []), ...(answer.query?.redirects ?? [])]) {
        from.set(move.to, from.get(move.from) ?? move.from);
      }
      for (const page of answer.query?.pages ?? []) {
        const revision = page.revisions?.[0];
        const want = wanted.get(from.get(page.title) ?? page.title);
        const drawing = firstDrawing(revision?.slots.main.content ?? "");
        // A season without an article may lead to the club's, which draws today's shirt.
        if (revision && want && drawing && page.title.includes(String(want.year))) {
          const { club, year, calendar } = want;
          found.push({
            club,
            year,
            season: calendar ? String(year) : `${year}-${String((year + 1) % 100).padStart(2, "0")}`,
            article: page.title,
            url: `https://en.wikipedia.org/w/index.php?title=${encodeURIComponent(page.title.replaceAll(" ", "_"))}&oldid=${revision.revid}`,
            drawing,
          });
        }
      }
      next = answer.continue;
    }
    log(`${index + 1} of ${batches.length} requests, ${found.length} shirts`);
  }
  return found;
}
