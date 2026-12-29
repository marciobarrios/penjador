/**
 * Writes db/seed/clubs.json from Wikidata (CC0). National team membership comes from English
 * Wikipedia's list, because Wikidata does not say cleanly who is in FIFA.
 *
 * Run: bun scripts/fetch-clubs.ts
 * Raw responses are cached outside the repo; delete the cache to fetch fresh data.
 */
import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { normalize, slugify } from "../src/lib/normalize.ts";

export interface ClubRecord {
  wikidata_id: string;
  slug: string;
  name: string;
  aliases: Array<string>;
  kind: "club" | "national";
  country: string | null;
  founded: number | null;
  colors: Array<string>;
  wikipedia_url: string | null;
  fame: number;
}

const MIN_SITELINKS = 12;
const MAX_ALIASES = 12;
const USER_AGENT = "football-kit-catalogue-script/1.0";
const CACHE_DIR = process.env.CATALOGUE_CACHE_DIR ?? join(tmpdir(), "football-kit-catalogue-cache");

const intervals = new Map<string, number>();
const lastRequest = new Map<string, number>();

/** A cached, paced request. The pace slows down for good once a host says we are too fast. */
export async function cachedRequest(url: string, params: Record<string, string>): Promise<string> {
  const body = new URLSearchParams(params).toString();
  const key = createHash("sha256").update(`${url}?${body}`).digest("hex");
  const path = join(CACHE_DIR, `${key}.json`);
  const cached = Bun.file(path);
  if (await cached.exists()) {
    return cached.text();
  }
  await mkdir(CACHE_DIR, { recursive: true });

  const host = new URL(url).host;
  for (let attempt = 1; attempt <= 8; attempt += 1) {
    const interval = intervals.get(host) ?? 1200;
    const wait = (lastRequest.get(host) ?? 0) + interval - Date.now();
    if (wait > 0) {
      await Bun.sleep(wait);
    }
    lastRequest.set(host, Date.now());

    let response: Response;
    let text: string;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/sparql-results+json, application/json",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
        signal: AbortSignal.timeout(120_000),
      });
      text = await response.text();
    } catch (error) {
      console.warn(`${host}: ${String(error)}, retrying`);
      await Bun.sleep(5000 * attempt);
      continue;
    }

    if (response.status === 429 || response.status === 503) {
      const retryAfter = Number(response.headers.get("retry-after")) || 30 * attempt;
      intervals.set(host, Math.min(interval * 2, 6500));
      console.warn(`${host}: ${response.status}, waiting ${retryAfter}s`);
      await Bun.sleep(retryAfter * 1000);
      continue;
    }
    // Both services can report a failure inside a 200 response, which must not be cached.
    if (!response.ok || !text.trimStart().startsWith("{") || text.startsWith('{"error"')) {
      console.warn(`${host}: ${response.status} ${text.slice(0, 160)}`);
      await Bun.sleep(5000 * attempt);
      continue;
    }
    await Bun.write(path, text);
    return text;
  }
  throw new Error(`Giving up on ${host}`);
}

/** The one place where JSON gets a type: these shapes are the ones the APIs document. */
export function parseJson<T>(text: string): T {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return JSON.parse(text) as T;
}

export function chunks<T>(items: ReadonlyArray<T>, size: number): Array<Array<T>> {
  const result: Array<Array<T>> = [];
  for (let start = 0; start < items.length; start += size) {
    result.push(items.slice(start, start + size));
  }
  return result;
}

/** One record per line keeps the files small and their diffs readable. */
export function toJsonLines(records: ReadonlyArray<object>): string {
  return `[\n${records.map((record) => JSON.stringify(record)).join(",\n")}\n]\n`;
}

type Binding = Record<string, { value: string } | undefined>;

async function sparql(query: string): Promise<Array<Binding>> {
  const text = await cachedRequest("https://query.wikidata.org/sparql", { query });
  const data = parseJson<{ results: { bindings: Array<Binding> } }>(text);
  return data.results.bindings;
}

const entityId = (uri: string | undefined): string => uri?.split("/").at(-1) ?? "";

type Value = string | { id?: string; time?: string; text?: string; language?: string };

interface Claim {
  rank: "preferred" | "normal" | "deprecated";
  mainsnak: { datavalue?: { value: Value } };
  qualifiers?: { P582?: Array<unknown> };
}

interface Entity {
  id: string;
  labels?: Record<string, { value: string }>;
  aliases?: Record<string, Array<{ value: string }>>;
  descriptions?: Record<string, { value: string }>;
  claims?: Record<string, Array<Claim>>;
  sitelinks?: { enwiki?: { url?: string } };
}

async function entities(ids: ReadonlyArray<string>, props: string): Promise<Map<string, Entity>> {
  const found = new Map<string, Entity>();
  const pending = chunks([...ids].sort(), 50);
  let done = 0;
  for (let batch = pending.shift(); batch !== undefined; batch = pending.shift()) {
    const text = await cachedRequest("https://www.wikidata.org/w/api.php", {
      action: "wbgetentities",
      format: "json",
      ids: batch.join("|"),
      props,
      languages: "en|mul|ca|es",
      ...(props.includes("sitelinks") ? { sitefilter: "enwiki" } : null),
    });
    const data = parseJson<{ entities: Record<string, Entity>; warnings?: object }>(text);
    // Big answers are cut short without an error, so ask again for half as many.
    if (batch.length > 1 && JSON.stringify(data.warnings ?? {}).includes("truncated")) {
      pending.unshift(...chunks(batch, Math.ceil(batch.length / 2)));
      continue;
    }
    for (const [id, entity] of Object.entries(data.entities)) {
      found.set(id, entity);
    }
    done += batch.length;
    if (Math.floor(done / 1000) !== Math.floor((done - batch.length) / 1000)) {
      console.log(`entities ${done}/${ids.length}`);
    }
  }
  return found;
}

/** Current values: preferred ones if there are any, and never ended or deprecated ones. */
function values(entity: Entity, property: string): Array<Value> {
  const claims = (entity.claims?.[property] ?? []).filter((claim) => claim.rank !== "deprecated");
  const current = claims.filter((claim) => claim.qualifiers?.P582 === undefined);
  const usable = current.length > 0 ? current : claims;
  const preferred = usable.filter((claim) => claim.rank === "preferred");
  return (preferred.length > 0 ? preferred : usable).flatMap((claim) => claim.mainsnak.datavalue?.value ?? []);
}

const itemIds = (entity: Entity, property: string): Array<string> =>
  values(entity, property).flatMap((value) => (typeof value === "object" && value.id ? [value.id] : []));

const texts = (entity: Entity, property: string): Array<string> =>
  values(entity, property).flatMap((value) => {
    if (typeof value === "string") {
      return [value];
    }
    return value.text ? [value.text] : [];
  });

const label = (entity: Entity | undefined, language: string): string | undefined => entity?.labels?.[language]?.value;

const englishLabel = (entity: Entity | undefined): string | undefined => label(entity, "en") ?? label(entity, "mul");

function founded(entity: Entity): number | null {
  const years = values(entity, "P571").flatMap((value) => {
    const year = typeof value === "object" ? Number(value.time?.slice(1, 5)) : Number.NaN;
    return year >= 1850 && year <= 2026 ? [year] : [];
  });
  return years.length === 0 ? null : Math.min(...years);
}

const COLOUR_WORDS = [
  "white",
  "black",
  "red",
  "blue",
  "green",
  "yellow",
  "orange",
  "purple",
  "violet",
  "maroon",
  "claret",
  "crimson",
  "scarlet",
  "gold",
  "amber",
  "silver",
  "grey",
  "pink",
  "brown",
  "navy",
  "turquoise",
];
const SPECIFIC_COLOURS: Record<string, string> = {
  "sky blue": "sky blue",
  "light blue": "sky blue",
  celeste: "sky blue",
  "navy blue": "navy",
  "dark blue": "navy",
  "royal blue": "blue",
  gray: "grey",
  golden: "gold",
  garnet: "maroon",
};

function colourWord(text: string): string | undefined {
  const lower = text.toLowerCase();
  return SPECIFIC_COLOURS[lower] ?? COLOUR_WORDS.find((word) => lower === word || lower.endsWith(` ${word}`));
}

function colours(entity: Entity, names: Map<string, Entity>): Array<string> {
  const words = itemIds(entity, "P6364").flatMap((id) => colourWord(englishLabel(names.get(id)) ?? "") ?? []);
  return [...new Set(words)].slice(0, 3);
}

const LONG_PREFIX = /^(Club Atlético|Club Deportivo|Sport Club|Clube de Regatas do) /;
const CLUB_SUFFIX = / (CF|FC|S\.K\.)$/;

/** What people call the club: the article title when it is shorter than the label, without legal forms. */
function shortName(entity: Entity, english: string): string {
  const url = entity.sitelinks?.enwiki?.url;
  const title = url
    ? decodeURIComponent(url.split("/wiki/")[1] ?? "")
        .replaceAll("_", " ")
        .replace(/ \([^)]*\)$/, "")
    : "";
  const chosen = title !== "" && title.length < english.length ? title : english;
  const name = chosen.replace(/\s+(A\.)?F\.C\.$/, "");
  const known = new Set(entity.aliases?.en?.map((alias) => alias.value));
  // Only shorten further when Wikidata lists the shorter form too.
  return [name.replace(LONG_PREFIX, ""), name.replace(CLUB_SUFFIX, "")].find((short) => known.has(short)) ?? name;
}

/** Order matters: the list is cut at twelve, so what people type most comes first. */
function aliases(entity: Entity, name: string, extra: ReadonlyArray<string>): Array<string> {
  const of = (language: string): Array<string> => entity.aliases?.[language]?.map((alias) => alias.value) ?? [];
  const candidates = [
    ...extra,
    label(entity, "ca"),
    label(entity, "es"),
    englishLabel(entity),
    ...texts(entity, "P1705").slice(0, 2),
    ...texts(entity, "P1448").slice(0, 2),
    ...of("en").slice(0, 3),
    ...of("es").slice(0, 2),
    ...of("ca").slice(0, 1),
    ...texts(entity, "P1449").slice(0, 3),
    ...of("en").slice(3),
    ...of("es").slice(2),
    ...of("ca").slice(1),
  ];
  const seen = new Set([normalize(name)]);
  const result: Array<string> = [];
  for (const candidate of candidates) {
    const text = candidate?.trim() ?? "";
    const key = normalize(text);
    // Emoji and other symbol-only nicknames normalize to nothing and cannot be searched.
    if (key !== "" && text.length <= 80 && !seen.has(key)) {
      seen.add(key);
      result.push(text);
    }
  }
  return result.slice(0, MAX_ALIASES);
}

const HOME_NATIONS: Record<string, string> = {
  Q21: "gb-eng",
  Q22: "gb-sct",
  Q25: "gb-wls",
  Q26: "gb-nir",
  Q1410: "GI",
};
const NATION_NAMES: Record<string, string> = {
  England: "gb-eng",
  Scotland: "gb-sct",
  Wales: "gb-wls",
  "Northern Ireland": "gb-nir",
};
const UNITED_KINGDOM = "Q145";

async function ukNations(ids: ReadonlyArray<string>): Promise<Map<string, Set<string>>> {
  const found = new Map<string, Set<string>>();
  for (const batch of chunks([...ids].sort(), 80)) {
    const rows = await sparql(`SELECT DISTINCT ?c ?n WHERE {
      VALUES ?c { ${batch.map((id) => `wd:${id}`).join(" ")} }
      VALUES ?n { wd:Q21 wd:Q22 wd:Q25 wd:Q26 wd:Q1410 }
      ?c (wdt:P115|wdt:P159|wdt:P131|wdt:P276)/wdt:P131* ?n .
    }`);
    for (const row of rows) {
      const id = entityId(row.c?.value);
      found.set(id, (found.get(id) ?? new Set()).add(HOME_NATIONS[entityId(row.n?.value)] ?? ""));
    }
  }
  return found;
}

const FORMER_CODES = new Set(["AN", "CS", "DD", "SU", "YU"]);
// English towns whose clubs belong to the Welsh or Scottish game, and states without a code.
const COUNTRY_OVERRIDES: Record<string, string> = { The_New_Saints: "gb-wls", Berwick_Rangers: "gb-sct" };

const only = (codes: Iterable<string>): string | null => {
  const all = [...new Set(codes)];
  // Clubs often keep a state that no longer exists next to the current one.
  const current = all.filter((code) => !FORMER_CODES.has(code));
  const unique = current.length > 0 ? current : all;
  return unique.length === 1 ? (unique[0] ?? null) : null;
};

const notEngland = (codes: Iterable<string>): Array<string> => [...codes].filter((code) => code !== "gb-eng");

function country(entity: Entity, iso: Map<string, string>, nations: Set<string> | undefined): string | null {
  const codesOf = (ids: Array<string>): Array<string> => ids.flatMap((id) => HOME_NATIONS[id] ?? iso.get(id) ?? []);

  const states = itemIds(entity, "P17");
  const sport = itemIds(entity, "P1532");
  const british = states.some((id) => id === UNITED_KINGDOM || id in HOME_NATIONS);
  if (british || (states.length === 0 && sport.includes(UNITED_KINGDOM))) {
    // Welsh clubs in the English league are marked as playing for England, and some
    // English towns have Scottish or Welsh clubs, so anything but England wins.
    const sportNations = sport.flatMap((id) => HOME_NATIONS[id] ?? []);
    return (
      only(notEngland(sportNations)) ??
      only(notEngland(nations ?? [])) ??
      only(sportNations) ??
      only(nations ?? []) ??
      only(states.flatMap((id) => HOME_NATIONS[id] ?? []))
    );
  }
  return only(codesOf(states)) ?? (states.length === 0 ? only(codesOf(sport)) : null);
}

const WRONG_TYPE = /women|youth|reserve|under-\d|beach soccer|academy|farm team/i;
const WRONG_NAME =
  /\b(women('s)?|ladies|femenin\w*|femení|feminin\w*|frauen|reserves?|youth|juvenil|academy|under[- ]?\d\d|U-?\d\d)\b|\s(II|B)$|^Jong /i;
const CLUB_TYPE = "Q476028";
const FOOTBALL = "Q2736";
const NATIONAL_TYPE = "Q135408445";

async function fetchClubRows(): Promise<{ records: Array<Omit<ClubRecord, "slug">>; skipped: Record<string, number> }> {
  const rows = await sparql(`SELECT DISTINCT ?c ?s WHERE {
    ?c wdt:P31/wdt:P279* wd:${CLUB_TYPE}; wikibase:sitelinks ?s .
    FILTER(?s >= ${MIN_SITELINKS})
  }`);
  const fame = new Map(rows.map((row) => [entityId(row.c?.value), Number(row.s?.value)]));
  const sportsClubs = await sparql(`SELECT DISTINCT ?c ?s WHERE {
    VALUES ?k { wd:Q847017 wd:Q13580678 }
    ?c wdt:P31 ?k; wikibase:sitelinks ?s .
    FILTER(?s >= ${MIN_SITELINKS})
  }`);
  const sportsEntities = await entities(
    sportsClubs.map((row) => entityId(row.c?.value)).filter((id) => !fame.has(id)),
    "claims",
  );
  for (const row of sportsClubs) {
    const id = entityId(row.c?.value);
    const entity = sportsEntities.get(id);
    if (entity && itemIds(entity, "P641").includes(FOOTBALL)) {
      fame.set(id, Number(row.s?.value));
    }
  }
  console.log(`club candidates: ${fame.size}`);

  const found = await entities([...fame.keys()], "labels|aliases|claims|sitelinks/urls");
  const referenced = new Set<string>();
  for (const entity of found.values()) {
    for (const id of [...itemIds(entity, "P31"), ...itemIds(entity, "P6364")]) {
      referenced.add(id);
    }
  }
  const names = await entities([...referenced], "labels");

  const isoRows = await sparql("SELECT ?i ?code WHERE { ?i wdt:P297 ?code }");
  const iso = new Map(isoRows.map((row) => [entityId(row.i?.value), row.code?.value ?? ""]));
  // The kingdoms carry no code of their own.
  iso.set("Q29999", "NL").set("Q55", "NL").set("Q756617", "DK");
  const british = [...found.values()].filter((entity) =>
    [...itemIds(entity, "P17"), ...itemIds(entity, "P1532")].some((id) => id === UNITED_KINGDOM || id in HOME_NATIONS),
  );
  const nations = await ukNations(british.map((entity) => entity.id));

  // A broken chain of places still leaves the nation in the one-line description.
  const unplaced = british.filter((entity) => country(entity, iso, nations.get(entity.id)) === null);
  for (const [id, entity] of await entities(
    unplaced.map((e) => e.id),
    "descriptions",
  )) {
    const found_ = entity.descriptions?.en?.value.match(/\b(England|Scotland|Wales|Northern Ireland)\b/)?.[1];
    if (found_) {
      nations.set(id, new Set([NATION_NAMES[found_] ?? ""]));
    }
  }

  const skipped = { national: 0, womenYouthReserve: 0, noEnglishName: 0 };
  const records: Array<Omit<ClubRecord, "slug">> = [];
  for (const [id, sitelinks] of fame) {
    const entity = found.get(id);
    if (!entity) {
      continue;
    }
    const types = itemIds(entity, "P31");
    if (types.includes(NATIONAL_TYPE)) {
      skipped.national += 1;
      continue;
    }
    const label_ = englishLabel(entity);
    if (label_ === undefined) {
      skipped.noEnglishName += 1;
      continue;
    }
    const wrongType = types.some((type) => {
      const typeName = englishLabel(names.get(type)) ?? "";
      return WRONG_TYPE.test(typeName) || (/futsal/i.test(typeName) && !types.includes(CLUB_TYPE));
    });
    if (wrongType || WRONG_NAME.test(label_)) {
      skipped.womenYouthReserve += 1;
      continue;
    }
    const name = shortName(entity, label_);
    records.push({
      wikidata_id: id,
      name,
      aliases: aliases(entity, name, []),
      kind: "club",
      country:
        COUNTRY_OVERRIDES[
          englishLabel(entity)
            ?.replace(/ F\.C\.$/, "")
            .replaceAll(" ", "_") ?? ""
        ] ?? country(entity, iso, nations.get(id)),
      founded: founded(entity),
      colors: colours(entity, names),
      wikipedia_url: entity.sitelinks?.enwiki?.url ?? null,
      fame: sitelinks,
    });
  }
  return { records, skipped };
}

/** Teams in the FIFA section of the list. Associate members that are not in FIFA are in italics. */
async function fifaTeamNames(): Promise<Array<string>> {
  const text = await cachedRequest("https://en.wikipedia.org/w/api.php", {
    action: "parse",
    page: "List of men's national association football teams",
    prop: "wikitext",
    format: "json",
    formatversion: "2",
  });
  const data = parseJson<{ parse: { wikitext: string } }>(text);
  const { wikitext } = data.parse;
  const section = wikitext.slice(
    wikitext.indexOf("==Members of FIFA"),
    wikitext.indexOf("==National teams not affiliated"),
  );
  const teams = [...section.matchAll(/^\*\s*\{\{fb\|([^|}]+)(?:\|name=\s*([^|}]+))?\}\}/gm)].map((match) => {
    const team = (match[1] ?? "").trim();
    // Country codes such as TLS are no use as a name.
    return /^[A-Z]{3}$/.test(team) ? (match[2] ?? team).trim() : team.replace(", China", "");
  });
  return [...new Set(teams)];
}

const NATIONAL_CODES: Record<string, string> = { Netherlands: "NL", "Chinese Taipei": "TW" };
const FORMER_TEAMS = ["Yugoslavia", "Soviet Union", "Czechoslovakia", "East Germany"];
const NATIONAL_ALIASES: Record<string, Array<string>> = {
  // Wikidata has no separate item for West Germany: it is the same team as Germany.
  Germany: ["West Germany", "Alemania Occidental", "Alemanya Occidental"],
  "Soviet Union": ["USSR", "URSS", "CCCP"],
};

/** Article titles to Wikidata items, following redirects. */
async function wikidataIds(titles: ReadonlyArray<string>): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  for (const batch of chunks(titles, 50)) {
    const text = await cachedRequest("https://en.wikipedia.org/w/api.php", {
      action: "query",
      titles: batch.join("|"),
      redirects: "1",
      prop: "pageprops",
      ppprop: "wikibase_item",
      format: "json",
      formatversion: "2",
    });
    const { query } = parseJson<{
      query: {
        redirects?: Array<{ from: string; to: string }>;
        normalized?: Array<{ from: string; to: string }>;
        pages: Array<{ title: string; pageprops?: { wikibase_item?: string } }>;
      };
    }>(text);
    const moves = new Map([...(query.normalized ?? []), ...(query.redirects ?? [])].map((m) => [m.from, m.to]));
    const items = new Map(query.pages.map((page) => [page.title, page.pageprops?.wikibase_item]));
    for (const title of batch) {
      let target = title;
      for (let hop = 0; hop < 3; hop += 1) {
        target = moves.get(target) ?? target;
      }
      const item = items.get(target);
      if (item) {
        result.set(title, item);
      }
    }
  }
  return result;
}

const titles = (team: string): Array<string> =>
  ["men's national football team", "men's national soccer team", "national football team"].map(
    (suffix) => `${team} ${suffix}`,
  );

async function fetchNationalRows(): Promise<Array<Omit<ClubRecord, "slug">>> {
  const teams = [...(await fifaTeamNames()), ...FORMER_TEAMS];
  // Many plain titles are now pages about both the men's and the women's team.
  const ids = await wikidataIds(teams.flatMap(titles));
  const found = await entities([...new Set(ids.values())], "labels|aliases|claims|sitelinks/urls");
  const referenced = new Set<string>();
  for (const entity of found.values()) {
    for (const id of [...itemIds(entity, "P1532"), ...itemIds(entity, "P6364")]) {
      referenced.add(id);
    }
  }
  const names = await entities([...referenced], "labels|claims");
  const rows = await sparql(`SELECT ?c ?s WHERE {
    VALUES ?c { ${[...found.keys()].map((id) => `wd:${id}`).join(" ")} }
    ?c wikibase:sitelinks ?s .
  }`);
  const fame = new Map(rows.map((row) => [entityId(row.c?.value), Number(row.s?.value)]));

  const records: Array<Omit<ClubRecord, "slug">> = [];
  const missing: Array<string> = [];
  for (const team of teams) {
    const entity = titles(team)
      .flatMap((title) => found.get(ids.get(title) ?? "") ?? [])
      .find((candidate) => itemIds(candidate, "P31").includes(NATIONAL_TYPE));
    if (!entity) {
      missing.push(team);
      continue;
    }
    const nationId = itemIds(entity, "P1532")[0] ?? "";
    const nation = names.get(nationId);
    const code = nation ? texts(nation, "P297")[0] : undefined;
    const countryNames = nation
      ? [label(nation, "ca"), label(nation, "es"), englishLabel(nation)].filter((n) => n !== undefined)
      : [];
    const former = FORMER_TEAMS.includes(team);
    records.push({
      wikidata_id: entity.id,
      name: team,
      aliases: aliases(entity, team, [...(NATIONAL_ALIASES[team] ?? []), ...countryNames]),
      kind: "national",
      country: former ? null : (HOME_NATIONS[nationId] ?? code ?? NATIONAL_CODES[team] ?? null),
      founded: founded(entity),
      colors: colours(entity, names),
      wikipedia_url: entity.sitelinks?.enwiki?.url ?? null,
      fame: fame.get(entity.id) ?? 0,
    });
  }
  if (missing.length > 0) {
    console.warn(`national teams without a Wikidata item: ${missing.join(", ")}`);
  }
  return records;
}

/** The more famous club keeps the plain slug. Slugs already published in the file never change. */
function withSlugs(records: Array<Omit<ClubRecord, "slug">>, previous: Map<string, string>): Array<ClubRecord> {
  const taken = new Set(records.flatMap((record) => previous.get(record.wikidata_id) ?? []));
  const ordered = [...records].sort((a, b) => b.fame - a.fame || a.wikidata_id.localeCompare(b.wikidata_id));
  return ordered.map(({ wikidata_id, ...record }) => {
    let slug = previous.get(wikidata_id);
    if (slug === undefined) {
      const base = slugify(record.name) || wikidata_id.toLowerCase();
      const withCountry = record.country ? `${base}-${record.country}` : base;
      const options = [base, withCountry, ...(record.founded ? [`${withCountry}-${record.founded}`] : [])];
      slug = options.find((option) => !taken.has(option)) ?? `${withCountry}-${wikidata_id.toLowerCase()}`;
      taken.add(slug);
    }
    return { wikidata_id, slug, ...record };
  });
}

if (import.meta.main) {
  const output = new URL("../db/seed/clubs.json", import.meta.url).pathname;
  const file = Bun.file(output);
  const previousClubs = (await file.exists()) ? parseJson<Array<ClubRecord>>(await file.text()) : [];
  const previous = new Map<string, string>(previousClubs.map((c) => [c.wikidata_id, c.slug]));

  const { records: clubs, skipped } = await fetchClubRows();
  const nationals = await fetchNationalRows();
  const nationalIds = new Set(nationals.map((team) => team.wikidata_id));
  const all = withSlugs([...clubs.filter((club) => !nationalIds.has(club.wikidata_id)), ...nationals], previous);

  await Bun.write(output, toJsonLines(all));
  console.log(`clubs: ${clubs.length}, national teams: ${nationals.length}, skipped: ${JSON.stringify(skipped)}`);
}
