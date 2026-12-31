/**
 * Writes db/seed/shirt-pages.json: the page of each club on oldfootballshirts.com, which lists its shirts by season
 * and kind. It reads the site's map, one page; the app reads a club's page when somebody scans a shirt of that club.
 *
 * Run: bun scripts/fetch-shirt-pages.ts, after scripts/fetch-clubs.ts.
 */
import { clubSearch, normalize } from "../src/lib/normalize.ts";
import { SHIRT_PAGES_SITE } from "../src/lib/shirt-page.ts";
import { parseJson, toJsonLines } from "./fetch-clubs.ts";
import type { ClubRecord } from "./fetch-clubs.ts";

export type ShirtPageRecord = { wikidata_id: string; path: string };

/** Countries as the site names them where English has another name, or where one country has several teams. */
const COUNTRIES: Record<string, string> = {
  english: "gb-eng",
  england: "gb-eng",
  scottish: "gb-sct",
  scotland: "gb-sct",
  wales: "gb-wls",
  "northern ireland": "gb-nir",
  "republic of ireland": "IE",
  turkey: "TR",
  "czech republic": "CZ",
  "bosnia herzegovina": "BA",
  usa: "US",
  "ivory coast": "CI",
};
/** Headings of national teams name a confederation. */
const NATIONAL = /\((UEFA|CONCACAF|CONMEBOL|CAF|AFC|OFC)\)|Disbanded International|Non FIFA/;

/** Clubs the site calls by a name the catalogue does not have. */
const BY_HAND: Record<string, string> = {
  Q164134: "usa",
  Q1457: "sampdoria",
  Q75729: "sporting-club",
  Q176371: "cska-moscow",
  Q175145: "cote-d-ivoire",
  Q189275: "cccp-ussr",
  Q702455: "red-bull-leipzig",
  Q17497: "dynamo-moscow",
  Q204881: "malmo",
  Q270080: "congo-dr",
};

const names = new Intl.DisplayNames("en", { type: "region" });
const byName = new Map(Object.entries(COUNTRIES));
for (const first of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
  for (const second of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    const code = first + second;
    // Codes of countries that no longer exist answer with the name of the one that took their place.
    if (new Intl.Locale(`und-${code}`).region !== code) {
      continue;
    }
    const name = normalize(names.of(code) ?? code);
    if (name !== normalize(code) && !byName.has(name)) {
      byName.set(name, code);
    }
  }
}

function countryOf(heading: string): string | null {
  const words = normalize(heading).split(" ");
  for (let count = Math.min(words.length, 5); count > 0; count -= 1) {
    const code = byName.get(words.slice(0, count).join(" "));
    if (code !== undefined) {
      return code;
    }
  }
  return null;
}

const clean = (text: string) =>
  text
    .replaceAll("&amp;", "&")
    .replaceAll("&#039;", "'")
    .replaceAll("’", "'")
    .replace(/ football shirts$/, "")
    .trim();

type Team = { path: string; name: string; country: string | null; isNational: boolean };

/** The teams in the site's map, each under the heading of its league. Women's teams are not in the catalogue. */
function* teamsIn(map: string): Generator<Team> {
  let heading = "";
  for (const match of map.matchAll(
    /<h3[^>]*>\s*<a[^>]*>([^<]*)<|<a[^>]*href="(\/en\/teams\/[^"]*-t\d+\.html)"[^>]*>([^<]*)</g,
  )) {
    const [, title, path, label] = match;
    if (title !== undefined) {
      heading = clean(title);
    } else if (path !== undefined && label !== undefined && !/women|ladies|damallsvenskan|wsl/i.test(heading + label)) {
      const isNational = NATIONAL.test(heading);
      yield {
        path,
        name: clean(label).replaceAll(/\([^)]*\)/g, " "),
        country: isNational ? null : countryOf(heading),
        isNational,
      };
    }
  }
}

async function main(): Promise<void> {
  const clubs = parseJson<Array<ClubRecord>>(await Bun.file(new URL("../db/seed/clubs.json", import.meta.url)).text());
  const byKey = new Map<string, Array<ClubRecord>>();
  for (const club of clubs) {
    for (const key of new Set(clubSearch(club.name, club.aliases).split(" | "))) {
      byKey.set(key, [...(byKey.get(key) ?? []), club]);
    }
  }

  const response = await fetch(`${SHIRT_PAGES_SITE}/en/sitemap.php`, { headers: { "user-agent": "shirt-lookup/1.0" } });
  if (!response.ok) {
    throw new Error(`The site map answered ${response.status}`);
  }
  const map = await response.text();

  const teams = [...teamsIn(map)];
  const found = new Map<string, { path: string; isExact: boolean }>();
  const keep = (club: ClubRecord, team: Team, key: string) => {
    // Two pages can fit one club, such as a team that was founded again: the one with the club's own name wins.
    const isExact = clubSearch(club.name, []).split(" | ").includes(key);
    const before = found.get(club.wikidata_id);
    if (before === undefined || (isExact && !before.isExact)) {
      found.set(club.wikidata_id, { path: team.path, isExact });
    }
  };
  const abroad: Array<{ team: Team; key: string }> = [];
  for (const team of teams) {
    const [exact, loose = exact] = clubSearch(team.name, []).split(" | ");
    const candidates = [...new Set([exact, loose])].flatMap((key) =>
      (byKey.get(key) ?? []).filter((club) =>
        team.isNational ? club.kind === "national" : club.kind === "club" && club.country === team.country,
      ),
    );
    const [best] = candidates.toSorted((a, b) => b.fame - a.fame);
    if (best === undefined) {
      abroad.push({ team, key: exact });
    } else {
      keep(best, team, exact);
    }
  }
  // Some clubs play in the league of another country: Swansea City in England, Monaco in France.
  for (const { team, key } of abroad) {
    const [only, ...others] = team.isNational ? [] : (byKey.get(key) ?? []).filter((club) => club.kind === "club");
    if (only !== undefined && others.length === 0 && !found.has(only.wikidata_id)) {
      keep(only, team, key);
    }
  }
  for (const [id, name] of Object.entries(BY_HAND)) {
    const team = teams.find(({ path }) => path.split("/")[4] === name);
    if (team === undefined) {
      console.warn(`No page for ${name}`);
    } else {
      found.set(id, { path: team.path, isExact: true });
    }
  }

  const records: Array<ShirtPageRecord> = [...found]
    .map(([wikidata_id, { path }]) => ({ wikidata_id, path }))
    .toSorted((a, b) => a.wikidata_id.localeCompare(b.wikidata_id));
  await Bun.write(new URL("../db/seed/shirt-pages.json", import.meta.url), toJsonLines(records));
  console.log(`pages: ${teams.length}, matched: ${records.length} of ${clubs.length} clubs`);
  const famous = clubs.filter((club) => club.fame >= 60 && !found.has(club.wikidata_id)).map((club) => club.name);
  console.log(`famous clubs without a page: ${famous.length}`, famous.join(", "));
}

await main();
