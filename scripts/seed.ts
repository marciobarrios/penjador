/**
 * Loads db/seed/*.json into the database. Running it again changes nothing.
 *
 * Run: bun --env-file=.env.local scripts/seed.ts
 */
import pg from "pg";
import { clubSearch, normalize } from "../src/lib/normalize.ts";
import { chunks, parseJson } from "./fetch-clubs.ts";
import type { ClubRecord } from "./fetch-clubs.ts";
import type { KitPeriodRecord } from "./fetch-kit-periods.ts";
import type { ShirtPageRecord } from "./fetch-shirt-pages.ts";

const BATCH = 500;

const read = async <T>(name: string): Promise<Array<T>> =>
  parseJson<Array<T>>(await Bun.file(new URL(`../db/seed/${name}`, import.meta.url)).text());

/** A new club must not take a slug that another row already has, such as one an admin added. */
async function freeSlugs(client: pg.Client, clubs: Array<ClubRecord>): Promise<Array<ClubRecord>> {
  const { rows } = await client.query<{ slug: string; wikidata_id: string | null }>(
    "select slug, wikidata_id from clubs",
  );
  const known = new Set(rows.map((row) => row.wikidata_id));
  const taken = new Set(rows.map((row) => row.slug));
  return clubs.map((club) => {
    if (known.has(club.wikidata_id) || !taken.has(club.slug)) {
      return club;
    }
    return { ...club, slug: `${club.slug}-${club.wikidata_id.toLowerCase()}` };
  });
}

async function upsertClubs(client: pg.Client, clubs: Array<ClubRecord>): Promise<void> {
  for (const batch of chunks(clubs, BATCH)) {
    const rows = batch.map((club) => ({ ...club, search: clubSearch(club.name, club.aliases) }));
    // The slug is not updated: links to a club must keep working.
    await client.query(
      `insert into clubs (slug, name, aliases, kind, country, founded, colors, wikidata_id, wikipedia_url, fame, search)
       select slug, name, array(select jsonb_array_elements_text(aliases)), kind, country, founded,
         array(select jsonb_array_elements_text(colors)), wikidata_id, wikipedia_url, fame, search
       from jsonb_to_recordset($1::jsonb) as x(slug text, name text, aliases jsonb, kind text, country text,
         founded int, colors jsonb, wikidata_id text, wikipedia_url text, fame int, search text)
       on conflict (wikidata_id) do update set name = excluded.name, aliases = excluded.aliases,
         kind = excluded.kind, country = excluded.country, founded = excluded.founded, colors = excluded.colors,
         wikipedia_url = excluded.wikipedia_url, fame = excluded.fame, search = excluded.search`,
      [JSON.stringify(rows)],
    );
  }
}

async function replacePeriods(
  client: pg.Client,
  clubs: Array<ClubRecord>,
  periods: Array<KitPeriodRecord>,
): Promise<void> {
  await client.query(
    "delete from club_kit_periods p using clubs c where p.club_id = c.id and c.wikidata_id = any($1)",
    [clubs.map((club) => club.wikidata_id)],
  );
  for (const batch of chunks(periods, BATCH)) {
    const rows = batch.map((period) => ({ ...period, value_key: normalize(period.value) }));
    await client.query(
      `insert into club_kit_periods (club_id, kind, value, value_key, start_year, end_year, source_url)
       select c.id, x.kind, x.value, x.value_key, x.start_year, x.end_year, x.source_url
       from jsonb_to_recordset($1::jsonb) as x(wikidata_id text, kind text, value text, value_key text,
         start_year int, end_year int, source_url text)
       join clubs c using (wikidata_id)`,
      [JSON.stringify(rows)],
    );
  }
}

/** A page that moved is read again. One that stays keeps what was read from it. */
async function upsertShirtPages(client: pg.Client, pages: Array<ShirtPageRecord>): Promise<void> {
  for (const batch of chunks(pages, BATCH)) {
    await client.query(
      `insert into shirt_pages (club_id, path)
       select c.id, x.path from jsonb_to_recordset($1::jsonb) as x(wikidata_id text, path text)
       join clubs c using (wikidata_id)
       on conflict (club_id) do update set path = excluded.path, shirts = '[]', read_at = null
         where shirt_pages.path <> excluded.path`,
      [JSON.stringify(batch)],
    );
  }
}

const clubs = await read<ClubRecord>("clubs.json");
const periods = await read<KitPeriodRecord>("kit-periods.json");
const pages = await read<ShirtPageRecord>("shirt-pages.json");

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("begin");
  await upsertClubs(client, await freeSlugs(client, clubs));
  await replacePeriods(client, clubs, periods);
  await upsertShirtPages(client, pages);
  await client.query("commit");

  const { rows } = await client.query<Record<string, number>>(
    `select (select count(*)::int from clubs) as clubs,
       (select count(*)::int from clubs where kind = 'national') as national_teams,
       (select count(*)::int from club_kit_periods) as periods,
       (select count(distinct club_id)::int from club_kit_periods where kind = 'maker') as with_maker,
       (select count(distinct club_id)::int from club_kit_periods where kind = 'sponsor') as with_sponsor,
       (select count(*)::int from shirt_pages) as shirt_pages`,
  );
  console.log(`read: ${clubs.length} clubs, ${periods.length} periods, ${pages.length} shirt pages`);
  console.log("in database:", rows[0]);
} catch (error) {
  await client.query("rollback");
  throw error;
} finally {
  await client.end();
}
