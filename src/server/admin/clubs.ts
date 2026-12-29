import "server-only";
import { toColors } from "@/lib/domain";
import type { Color } from "@/lib/domain";
import { normalize } from "@/lib/normalize";
import { query, queryOne } from "../db";
import { paged } from "./paging";

export type ClubSummary = {
  id: number;
  name: string;
  kind: "club" | "national";
  country: string | null;
  kits: number;
  periods: number;
};

export async function listClubs(filters: { q: string; page: number }) {
  return paged<ClubSummary>(
    `select c.id, c.name, c.kind, c.country,
       (select count(*)::int from kits where club_id = c.id and status <> 'merged') as kits,
       (select count(*)::int from club_kit_periods where club_id = c.id) as periods
     from clubs c
     where $1 = '' or c.search like '%' || $1 || '%'
     order by c.fame desc, c.name, c.id`,
    [normalize(filters.q)],
    filters.page,
  );
}

export type KitPeriod = {
  id: number;
  kind: "maker" | "sponsor";
  value: string;
  startYear: number;
  endYear: number;
  sourceUrl: string;
};

export type ClubDetail = Omit<ClubSummary, "periods"> & {
  aliases: Array<string>;
  colors: Array<Color>;
  periods: Array<KitPeriod>;
};

export async function getClub(id: number): Promise<ClubDetail | null> {
  const [club, periods] = await Promise.all([
    queryOne<Omit<ClubDetail, "periods" | "colors"> & { colors: Array<string> }>(
      `select id, name, kind, country, aliases, colors,
         (select count(*)::int from kits where club_id = clubs.id and status <> 'merged') as kits
       from clubs where id = $1`,
      [id],
    ),
    query<KitPeriod>(
      `select id, kind, value, start_year as "startYear", end_year as "endYear", source_url as "sourceUrl"
       from club_kit_periods where club_id = $1 order by kind, start_year, id`,
      [id],
    ),
  ]);
  return club === null ? null : { ...club, colors: toColors(club.colors), periods };
}
