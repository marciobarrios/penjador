import "server-only";
import type { Cursor } from "@/lib/cursor";
import { encodeCursor } from "@/lib/cursor";
import type { Filters } from "@/lib/explore";
import { normalize } from "@/lib/normalize";
import type { ShirtCard } from "@/lib/shirt";
import type { Person } from "@/lib/social";
import { query, queryOne } from "./db";
import { CARD_COLUMNS, CARD_JOINS, toCard } from "./shirts";
import type { CardRow } from "./shirts";
import { PERSON_COLUMNS, toPerson } from "./social";
import { PUBLIC_SHIRT, publicProfile } from "./visibility";

export const PAGE_SIZE = 24;

/** Accents off, in SQL, for the names people type without them. */
const plain = (column: string) => `translate(lower(${column}), 'àáâäãèéêëìíîïòóôöõùúûüçñ', 'aaaaaeeeeiiiiooooouuuucn')`;

/** A search such as "barça 1992 kappa": the words, and the season when one of them is a year. */
export function searchWords(text: string): { words: Array<string>; year: number | null } {
  const all = normalize(text).split(" ").filter(Boolean);
  const year = all.find((word) => /^(19|20)\d\d$/.test(word));
  return { words: all.filter((word) => word !== year).slice(0, 6), year: year === undefined ? null : Number(year) };
}

type Where = { sql: string; values: Array<unknown> };

/** Conditions on `k` (kits) and `c` (clubs), numbering their parameters after those already there. */
export function kitConditions(filters: Filters, values: Array<unknown>, extra: ReadonlyArray<string> = []): Where {
  const parts: Array<string> = [];
  const param = (value: unknown) => `$${values.push(value)}`;
  if (filters.decade !== null) {
    const from = param(filters.decade);
    parts.push(`k.season_start between ${from}::int and ${from}::int + 9`);
  }
  if (filters.maker !== null) {
    parts.push(`k.maker = ${param(filters.maker)}`);
  }
  if (filters.country !== null) {
    parts.push(`c.country = ${param(filters.country)}`);
  }
  if (filters.color !== null) {
    parts.push(`${param(filters.color)} = any(k.colors)`);
  }
  const { words, year } = searchWords(filters.q);
  if (year !== null) {
    const season = param(year);
    parts.push(`${season}::int between k.season_start and k.season_end`);
  }
  if (words.length > 0) {
    const haystack = [plain("coalesce(k.maker, '')"), plain("coalesce(k.sponsor, '')"), "c.search", ...extra];
    parts.push(`not exists (select 1 from unnest(${param(words)}::text[]) w
      where position(w in concat_ws(' ', ${haystack.join(", ")})) = 0)`);
  } else if (year === null && filters.q !== "") {
    parts.push("false");
  }
  return { sql: parts.map((part) => ` and ${part}`).join(""), values };
}

export type Page = { shirts: Array<ShirtCard>; next: string | null };

/** Public shirts people own, newest first, a page at a time. */
export async function recentShirts(
  viewerId: string | null,
  filters: Filters,
  cursor: Cursor | null,
  clubId: number | null = null,
): Promise<Page> {
  const values: Array<unknown> = [viewerId];
  const { sql } = kitConditions(filters, values, [plain("coalesce(s.player, '')")]);
  let where = sql;
  if (clubId !== null) {
    where += ` and c.id = $${values.push(clubId)}`;
  }
  if (cursor !== null) {
    where += ` and (s.created_at, s.id) < ($${values.push(cursor.at)}::timestamptz, $${values.push(cursor.id)}::uuid)`;
  }
  const rows = await query<CardRow & { cursor_at: string }>(
    `select ${CARD_COLUMNS}, s.created_at::text as cursor_at from shirts s ${CARD_JOINS}
     where ${PUBLIC_SHIRT} and s.state = 'owned'${where}
     order by s.created_at desc, s.id desc limit ${PAGE_SIZE + 1}`,
    values,
  );
  const page = rows.slice(0, PAGE_SIZE);
  const last = page.at(-1);
  return {
    shirts: page.map((row) => toCard(row)),
    next: rows.length > PAGE_SIZE && last !== undefined ? encodeCursor({ at: last.cursor_at, id: last.id }) : null,
  };
}

export type FilterOptions = { decades: Array<number>; makers: Array<string>; countries: Array<string> };

/** Only values that lead somewhere: those of public shirts. */
export async function filterOptions(): Promise<FilterOptions> {
  const row = await queryOne<{
    decades: Array<number> | null;
    makers: Array<string> | null;
    countries: Array<string> | null;
  }>(
    `select
       array_agg(distinct k.season_start / 10 * 10) as decades,
       array_agg(distinct k.maker) filter (where k.maker is not null) as makers,
       array_agg(distinct c.country) filter (where c.country is not null) as countries
     from shirts s
     join profiles p on p.user_id = s.owner_id
     join kits k on k.id = s.kit_id
     join clubs c on c.id = k.club_id
     where ${PUBLIC_SHIRT} and s.state = 'owned'`,
  );
  return { decades: row?.decades ?? [], makers: row?.makers ?? [], countries: row?.countries ?? [] };
}

/** Public collectors by name or username. */
export async function searchPeople(text: string, viewerId: string | null): Promise<Array<Person>> {
  const words = normalize(text);
  const handle = text.trim().toLowerCase().replace(/^@/, "");
  if (words.length < 2) {
    return [];
  }
  const rows = await query<{ username: string; display_name: string; bio: string; shirts: number }>(
    `select ${PERSON_COLUMNS} from profiles p
     where ${publicProfile("p")} and (position($2 in ${plain("p.display_name")}) > 0 or position($3 in p.username) > 0)
     order by p.username limit 6`,
    [viewerId, words, handle],
  );
  return rows.map((row) => toPerson(row));
}
