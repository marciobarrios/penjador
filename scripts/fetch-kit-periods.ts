/**
 * Writes db/seed/kit-periods.json: who made and sponsored each club's shirts, read from tables in
 * English Wikipedia (CC BY-SA, so every row keeps a permalink to the revision it came from).
 *
 * Run: bun scripts/fetch-kit-periods.ts, after scripts/fetch-clubs.ts.
 */
import { cachedRequest, chunks, parseJson, toJsonLines } from "./fetch-clubs.ts";
import type { ClubRecord } from "./fetch-clubs.ts";
import { combinePeriods, parseKitTables } from "./kit-table.ts";
import type { KitPeriod } from "./kit-table.ts";

export interface KitPeriodRecord extends KitPeriod {
  wikidata_id: string;
  source_url: string;
}

interface Page {
  title: string;
  revision: number;
  wikitext: string;
}

const GUESS_FAME = 25;
const API = "https://en.wikipedia.org/w/api.php";

interface QueryResponse {
  continue?: Record<string, string>;
  query?: {
    normalized?: Array<{ from: string; to: string }>;
    redirects?: Array<{ from: string; to: string }>;
    search?: Array<{ title: string }>;
    pages?: Array<{ title: string; revisions?: Array<{ revid: number; slots: { main: { content?: string } } }> }>;
  };
}

async function api(params: Record<string, string>): Promise<QueryResponse> {
  const text = await cachedRequest(API, { action: "query", format: "json", formatversion: "2", ...params });
  const data = parseJson<QueryResponse>(text);
  return data;
}

/** Current wikitext by the title asked for, fifty at a time. */
async function pages(titles: ReadonlyArray<string>): Promise<Map<string, Page>> {
  const result = new Map<string, Page>();
  let done = 0;
  for (const batch of chunks([...new Set(titles)].sort(), 50)) {
    const moves = new Map<string, string>();
    const found = new Map<string, Page>();
    let next: Record<string, string> | undefined = {};
    while (next) {
      // Long answers come in parts: each one carries the content of some of the titles.
      const data: QueryResponse = await api({
        titles: batch.join("|"),
        redirects: "1",
        prop: "revisions",
        rvprop: "ids|content",
        rvslots: "main",
        ...next,
      });
      for (const move of [...(data.query?.normalized ?? []), ...(data.query?.redirects ?? [])]) {
        moves.set(move.from, move.to);
      }
      for (const page of data.query?.pages ?? []) {
        const revision = page.revisions?.[0];
        const wikitext = revision?.slots.main.content;
        if (revision && wikitext !== undefined) {
          found.set(page.title, { title: page.title, revision: revision.revid, wikitext });
        }
      }
      next = data.continue;
    }
    for (const title of batch) {
      let target = title;
      for (let hop = 0; hop < 3; hop += 1) {
        target = moves.get(target) ?? target;
      }
      const page = found.get(target);
      if (page) {
        result.set(title, page);
      }
    }
    done += batch.length;
    if (done % 500 === 0) {
      console.log(`articles ${done}`);
    }
  }
  return result;
}

const KIT_ARTICLE = /\b(kits?|colou?rs|sponsors?|sponsorship|shirts?|uniforms?|strip)\b/i;

/** Articles the club's own article sends readers to for its kits. */
function linkedKitArticles(wikitext: string): Array<string> {
  const templates = wikitext.matchAll(/\{\{\s*(?:main|main article|further|see also|details)\s*\|([^{}]+)\}\}/gi);
  return [...templates].flatMap((match) =>
    (match[1] ?? "")
      .split("|")
      .filter((part) => !part.includes("="))
      .map((part) => part.split("#")[0]?.trim() ?? "")
      .filter((title) => KIT_ARTICLE.test(title)),
  );
}

/** Kit articles the club article does not link with a template, matched by their title. */
async function searchedKitArticles(): Promise<Array<string>> {
  const titles: Array<string> = [];
  for (const query of [
    'intitle:kits insource:"manufacturer" football',
    'intitle:sponsors insource:"kit" football club',
  ]) {
    let next: Record<string, string> | undefined = {};
    for (let part = 0; next && part < 4; part += 1) {
      const data: QueryResponse = await api({
        list: "search",
        srsearch: query,
        srlimit: "50",
        srprop: "",
        ...next,
      });
      titles.push(...(data.query?.search ?? []).map((hit) => hit.title));
      next = data.continue;
    }
  }
  return titles;
}

const titleOf = (url: string): string => decodeURIComponent(url.split("/wiki/")[1] ?? "").replaceAll("_", " ");

const permalink = (page: Page): string =>
  `https://en.wikipedia.org/w/index.php?title=${encodeURIComponent(page.title.replaceAll(" ", "_"))}&oldid=${page.revision}`;

/** "List of Arsenal F.C. kits" and "Arsenal kits" both belong to "Arsenal F.C.". */
const subject = (title: string): string =>
  title
    .replace(/^(List of|History of( the)?)\s+/i, "")
    .replace(/\s+(kit history|kits and sponsors|kits|shirt sponsors|sponsors(hip)?)$/i, "")
    .replace(/\s+(A\.?)?F\.?C\.?$/, "");

async function main(): Promise<void> {
  const clubs: Array<ClubRecord> = parseJson<Array<ClubRecord>>(
    await Bun.file(new URL("../db/seed/clubs.json", import.meta.url)).text(),
  );
  const titled = clubs.flatMap((club) => (club.wikipedia_url ? [{ club, title: titleOf(club.wikipedia_url) }] : []));
  const articles = await pages(titled.map((item) => item.title));

  const bySubject = new Map(titled.map((item) => [subject(item.title), item.title]));
  const extra = new Map<string, Set<string>>();
  const add = (club: string, article: string): void => {
    extra.set(club, (extra.get(club) ?? new Set()).add(article));
  };
  for (const { title } of titled) {
    for (const link of linkedKitArticles(articles.get(title)?.wikitext ?? "")) {
      add(title, link);
    }
  }
  for (const hit of await searchedKitArticles()) {
    const club = bySubject.get(subject(hit));
    if (club && club !== hit) {
      add(club, hit);
    }
  }
  // Famous clubs often move the table to an article of its own without a template pointing there.
  for (const { club, title } of titled) {
    if (club.fame >= GUESS_FAME && parseKitTables(articles.get(title)?.wikitext ?? "").periods.length === 0) {
      for (const guess of [`${title} kits`, `List of ${title} kits`, `${title} kit history`]) {
        add(title, guess);
      }
    }
  }
  const subArticles = await pages([...extra.values()].flatMap((set) => [...set]));

  const records: Array<KitPeriodRecord> = [];
  const skipped: Record<string, number> = {};
  let withSubArticle = 0;
  for (const { club, title } of titled) {
    const main = articles.get(title);
    if (!main) {
      skipped["article not found"] = (skipped["article not found"] ?? 0) + 1;
      continue;
    }
    const linked = [...(extra.get(title) ?? [])].flatMap((link) => subArticles.get(link) ?? []);
    const own = new Map([main, ...linked].map((page) => [page.title, page]));
    const sources = [...own.values()].map((page) => {
      const parsed = parseKitTables(page.wikitext, page.title);
      for (const [reason, amount] of Object.entries(parsed.skipped)) {
        skipped[reason] = (skipped[reason] ?? 0) + amount;
      }
      const source_url = permalink(page);
      return (
        parsed.periods
          // A national shirt has no sponsor: tables there list the federation's partners.
          .filter((period) => club.kind === "club" || period.kind === "maker")
          .map((period) => ({ wikidata_id: club.wikidata_id, ...period, source_url }))
      );
    });
    withSubArticle += sources.slice(1).some((periods) => periods.length > 0) ? 1 : 0;
    records.push(...combinePeriods(sources, skipped));
  }

  records.sort(
    (a, b) => a.wikidata_id.localeCompare(b.wikidata_id) || a.kind.localeCompare(b.kind) || a.start_year - b.start_year,
  );
  await Bun.write(new URL("../db/seed/kit-periods.json", import.meta.url), toJsonLines(records));

  const withKind = (kind: string): number =>
    new Set(records.filter((r) => r.kind === kind).map((r) => r.wikidata_id)).size;
  console.log(
    `rows: ${records.length}, with maker: ${withKind("maker")}, with sponsor: ${withKind("sponsor")}, sub-articles used: ${withSubArticle}`,
  );
  console.log(skipped);
}

await main();
