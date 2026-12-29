import "server-only";
import { toColors, toPattern } from "@/lib/domain";
import type { Color, KitKind, Pattern } from "@/lib/domain";
import { normalize } from "@/lib/normalize";
import { query, queryOne } from "../db";
import { paged } from "./paging";
import { FIRST_PHOTO, photoColumn } from "./photos";
import type { AdminPhoto } from "./photos";

export const KIT_STATUSES = ["pending", "approved", "merged"] as const;
export type KitStatus = (typeof KIT_STATUSES)[number];

/** The same club and season as another kind, or the same kind a season earlier or later. For kits `k` and `d`. */
const LOOKS_ALIKE = `d.club_id = k.club_id and d.id <> k.id and d.status <> 'merged'
  and (d.season_start = k.season_start or (abs(d.season_start - k.season_start) = 1 and d.kind = k.kind))`;

export type KitSummary = {
  id: number;
  clubName: string;
  seasonStart: number;
  seasonEnd: number;
  kind: KitKind;
  maker: string | null;
  sponsor: string | null;
  status: KitStatus;
  shirts: number;
};

const SUMMARY = `k.id, c.name as "clubName", k.season_start as "seasonStart", k.season_end as "seasonEnd", k.kind,
  k.maker, k.sponsor, k.status, (select count(*)::int from shirts where kit_id = k.id) as shirts`;

/** Pending entries first: they are the ones waiting for somebody. */
export async function listKits(filters: { q: string; status: KitStatus | "all"; kind: KitKind | "all"; page: number }) {
  // A year in the search is the season, and the rest is the club.
  const year = /\b(?:18|19|20)\d\d\b/.exec(filters.q)?.[0];
  const club = normalize(year === undefined ? filters.q : filters.q.replace(year, ""));
  return paged<KitSummary & { duplicates: number }>(
    `select ${SUMMARY},
       case when k.status = 'merged' then 0
         else (select count(*)::int from kits d where ${LOOKS_ALIKE}) end as duplicates
     from kits k join clubs c on c.id = k.club_id
     where ($1 = '' or c.search like '%' || $1 || '%')
       and ($2::int is null or k.season_start = $2)
       and ($3 = 'all' or k.status = $3)
       and ($4 = 'all' or k.kind = $4)
     order by array_position(array['pending', 'approved', 'merged'], k.status), k.created_at desc, k.id desc`,
    [club, year ?? null, filters.status, filters.kind],
    filters.page,
  );
}

export type KitDetail = KitSummary & {
  clubId: number;
  clubSlug: string;
  clubCountry: string | null;
  clubKind: "club" | "national";
  colors: Array<Color>;
  pattern: Pattern;
  referenceUrl: string | null;
  mergedInto: number | null;
  createdBy: { id: string; username: string } | null;
  createdAt: Date;
  duplicates: Array<KitSummary>;
  /** Every other entry of the club that this one could be merged with. */
  siblings: Array<KitSummary>;
  /** The newest shirts that use it. */
  examples: Array<{ id: string; isVisible: boolean; owner: string; photo: AdminPhoto }>;
};

export async function getKit(id: number, viewerId: string): Promise<KitDetail | null> {
  const [kit, duplicates, siblings, examples] = await Promise.all([
    queryOne<
      Omit<KitDetail, "colors" | "pattern" | "duplicates" | "siblings" | "examples"> & {
        colors: Array<string>;
        pattern: string;
      }
    >(
      `select ${SUMMARY}, k.club_id as "clubId", c.slug as "clubSlug", c.country as "clubCountry",
         c.kind as "clubKind", k.colors, k.pattern, k.reference_url as "referenceUrl", k.merged_into as "mergedInto",
         k.created_at as "createdAt",
         case when p.user_id is null then null
           else jsonb_build_object('id', p.user_id, 'username', p.username) end as "createdBy"
       from kits k join clubs c on c.id = k.club_id left join profiles p on p.user_id = k.created_by
       where k.id = $1`,
      [id],
    ),
    query<KitSummary>(
      `select ${SUMMARY} from kits k join clubs c on c.id = k.club_id join kits d on d.id = $1
       where k.status <> 'merged' and ${LOOKS_ALIKE}
       order by k.season_start, k.kind, k.id`,
      [id],
    ),
    query<KitSummary>(
      `select ${SUMMARY} from kits k join clubs c on c.id = k.club_id
       where k.club_id = (select club_id from kits where id = $1) and k.id <> $1 and k.status <> 'merged'
       order by k.season_start, k.kind, k.id`,
      [id],
    ),
    query<KitDetail["examples"][number]>(
      `select s.id, op.username as owner,
         s.visibility = 'public' and op.visibility = 'public' and op.suspended_at is null as "isVisible",
         ${photoColumn("$2")}
       from shirts s join profiles op on op.user_id = s.owner_id
       left join lateral (${FIRST_PHOTO}) ph on true
       where s.kit_id = $1 order by "isVisible" desc, s.created_at desc limit 12`,
      [id, viewerId],
    ),
  ]);
  if (kit === null) {
    return null;
  }
  return {
    ...kit,
    colors: toColors(kit.colors),
    pattern: toPattern(kit.pattern),
    duplicates,
    siblings,
    examples,
  };
}
