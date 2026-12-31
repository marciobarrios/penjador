import "server-only";
import type { ClubDetail, KitPeriod, KitSummary } from "@/lib/catalog";
import { toColors, toPattern } from "@/lib/domain";
import type { KitKind, ShirtState } from "@/lib/domain";
import type { KitDrawing } from "@/lib/drawing";
import type { Filters } from "@/lib/explore";
import type { ShirtCard } from "@/lib/shirt";
import type { Person } from "@/lib/social";
import { query, queryOne } from "./db";
import { kitConditions } from "./feed";
import { CARD_COLUMNS, CARD_JOINS, KIT_DRAWING, toCard, VISIBLE_SHIRT } from "./shirts";
import type { CardRow } from "./shirts";
import { PERSON_COLUMNS, toPerson } from "./social";
import { PUBLIC_SHIRT } from "./visibility";

/**
 * Catalogue entries the viewer ($1) may know of. An entry waiting for review exists only for those who can see a shirt
 * of it: otherwise adding a private shirt would announce it to everyone.
 */
export const VISIBLE_KIT = `(k.status = 'approved' or (k.status = 'pending' and exists (
  select 1 from shirts s join profiles p on p.user_id = s.owner_id where s.kit_id = k.id and ${VISIBLE_SHIRT})))`;

const KIT_COLUMNS = `k.id, k.slug, k.season_start, k.season_end, k.kind, k.maker, k.sponsor, k.colors, k.pattern,
  k.status, k.reference_url, c.id as club_id, c.name as club_name, c.slug as club_slug, c.country as club_country,
  c.kind as club_kind, ${KIT_DRAWING}`;

type KitRow = {
  id: number;
  slug: string;
  season_start: number;
  season_end: number;
  kind: KitKind;
  maker: string | null;
  sponsor: string | null;
  colors: Array<string>;
  pattern: string;
  status: "pending" | "approved" | "merged";
  reference_url: string | null;
  club_id: number;
  club_name: string;
  club_slug: string;
  club_country: string | null;
  club_kind: "club" | "national";
  drawing: KitDrawing | null;
};

const toKit = (row: KitRow): KitSummary => ({
  id: row.id,
  slug: row.slug,
  club: {
    id: row.club_id,
    name: row.club_name,
    slug: row.club_slug,
    country: row.club_country,
    isNational: row.club_kind === "national",
  },
  seasonStart: row.season_start,
  seasonEnd: row.season_end,
  kind: row.kind,
  maker: row.maker,
  sponsor: row.sponsor,
  colors: toColors(row.colors),
  pattern: toPattern(row.pattern),
  isPending: row.status === "pending",
  referenceUrl: row.reference_url,
  drawing: row.drawing,
});

export async function searchKits(filters: Filters, viewerId: string | null, limit = 12): Promise<Array<KitSummary>> {
  const values: Array<unknown> = [viewerId, limit];
  const { sql } = kitConditions(filters, values);
  const rows = await query<KitRow>(
    `select ${KIT_COLUMNS} from kits k join clubs c on c.id = k.club_id
     where ${VISIBLE_KIT}${sql}
     order by c.fame desc, k.season_start desc, array_position(array['home', 'away', 'third', 'goalkeeper', 'special'], k.kind)
     limit $2`,
    values,
  );
  return rows.map((row) => toKit(row));
}

/**
 * Shirts to look at when nobody has asked for anything: those with a picture, first one of each club and then the rest,
 * in an order that changes every day.
 */
export async function kitsOfTheDay(viewerId: string | null, limit: number): Promise<Array<KitSummary>> {
  const rows = await query<KitRow>(
    `select ${KIT_COLUMNS} from kits k join clubs c on c.id = k.club_id
     join (
       select id, luck, row_number() over (partition by club_id order by luck) as turn
       from (select id, club_id, md5(id::text || current_date::text) as luck from kits) shuffled
       where exists (select 1 from kit_drawings where kit_id = shuffled.id and status = 'approved')
     ) picked on picked.id = k.id
     where ${VISIBLE_KIT} order by picked.turn, picked.luck limit $2`,
    [viewerId, limit],
  );
  return rows.map((row) => toKit(row));
}

export type KitLookup = { kit: KitSummary } | { mergedInto: string } | null;

/** A catalogue entry by its address. A merged one points to the entry it became. */
export async function lookUpKit(slug: string, viewerId: string | null): Promise<KitLookup> {
  const row = await queryOne<{ id: number; status: string; slug: string }>(
    `with recursive chain as (
       select id, slug, status, merged_into, 0 as depth from kits where slug = $1
       union all
       select k.id, k.slug, k.status, k.merged_into, chain.depth + 1
       from chain join kits k on k.id = chain.merged_into where chain.depth < 10
     )
     select id, status, slug from chain order by depth desc limit 1`,
    [slug],
  );
  if (row === null) {
    return null;
  }
  const found = await queryOne<KitRow>(
    `select ${KIT_COLUMNS} from kits k join clubs c on c.id = k.club_id where k.id = $2 and ${VISIBLE_KIT}`,
    [viewerId, row.id],
  );
  if (found === null) {
    return null;
  }
  return row.slug === slug ? { kit: toKit(found) } : { mergedInto: row.slug };
}

export type KitCrowd = {
  shirts: Array<ShirtCard>;
  owners: number;
  wanters: Array<Person>;
  wanted: number;
  /** The viewer's own shirts of this kit. */
  mine: Array<{ id: string; state: ShirtState }>;
};

/** Who has a kit and who wants it, among those whose shirts are public. */
export async function crowdOf(kitId: number, viewerId: string | null): Promise<KitCrowd> {
  const from = `from shirts s join profiles p on p.user_id = s.owner_id where s.kit_id = $1 and ${PUBLIC_SHIRT}`;
  const [shirts, counts, wanters, mine] = await Promise.all([
    query<CardRow>(
      `select ${CARD_COLUMNS} from shirts s ${CARD_JOINS}
       where s.kit_id = $2 and s.state = 'owned' and ${PUBLIC_SHIRT} order by s.created_at desc limit 48`,
      [viewerId, kitId],
    ),
    queryOne<{ owners: number; wanted: number }>(
      `select count(distinct s.owner_id) filter (where s.state = 'owned')::int as owners,
         count(distinct s.owner_id) filter (where s.state = 'wishlist')::int as wanted
       ${from}`,
      [kitId],
    ),
    query<{ username: string; display_name: string; bio: string; shirts: number }>(
      `select ${PERSON_COLUMNS} from profiles p
       where p.user_id in (select s.owner_id from shirts s join profiles p on p.user_id = s.owner_id
         where s.kit_id = $2 and s.state = 'wishlist' and ${PUBLIC_SHIRT})
       order by p.username limit 30`,
      [viewerId, kitId],
    ),
    query<{ id: string; state: ShirtState }>(
      "select id, state from shirts where kit_id = $1 and owner_id = $2 order by created_at desc",
      [kitId, viewerId],
    ),
  ]);
  return {
    shirts: shirts.map((row) => toCard(row)),
    owners: counts?.owners ?? 0,
    wanted: counts?.wanted ?? 0,
    wanters: wanters.map((row) => toPerson(row)),
    mine,
  };
}

export async function getClub(slug: string): Promise<ClubDetail | null> {
  const row = await queryOne<{
    id: number;
    name: string;
    slug: string;
    country: string | null;
    kind: "club" | "national";
    founded: number | null;
    colors: Array<string>;
    wikipedia_url: string | null;
  }>("select id, name, slug, country, kind, founded, colors, wikipedia_url from clubs where slug = $1", [slug]);
  return row === null
    ? null
    : {
        id: row.id,
        name: row.name,
        slug: row.slug,
        country: row.country,
        isNational: row.kind === "national",
        founded: row.founded,
        colors: toColors(row.colors),
        wikipediaUrl: row.wikipedia_url,
      };
}

export async function clubKits(clubId: number, viewerId: string | null): Promise<Array<KitSummary>> {
  const rows = await query<KitRow>(
    `select ${KIT_COLUMNS} from kits k join clubs c on c.id = k.club_id
     where k.club_id = $2 and ${VISIBLE_KIT}
     order by k.season_start desc, array_position(array['home', 'away', 'third', 'goalkeeper', 'special'], k.kind), k.id`,
    [viewerId, clubId],
  );
  return rows.map((row) => toKit(row));
}

export async function clubPeriods(clubId: number): Promise<Array<KitPeriod>> {
  return query<KitPeriod>(
    `select kind, value, start_year as start, end_year as "end", source_url as "sourceUrl"
     from club_kit_periods where club_id = $1 order by start_year, value`,
    [clubId],
  );
}
