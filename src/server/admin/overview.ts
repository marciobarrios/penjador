import "server-only";
import { timeZone } from "@/i18n/config";
import { query, queryOne } from "../db";
import { SCANS_PER_MONTH } from "../scans";

export type Overview = {
  people: number;
  shirts: number;
  pendingKits: number;
  openReports: number;
  scans: number;
  scanLimit: number;
  costUsd: number;
  clubKept: Ratio;
  seasonKept: Ratio;
  days: Array<{ day: string; scans: number; shirts: number; people: number }>;
};
export type Ratio = { kept: number; of: number };

type NavCounts = { pendingKits: number; openReports: number; pendingDrawings: number };

/** What the sidebar counts, on every admin page. */
export async function navCounts(): Promise<NavCounts> {
  const row = await queryOne<NavCounts>(
    `select (select count(*)::int from kits where status = 'pending') as "pendingKits",
       (select count(*)::int from reports where resolved_at is null) as "openReports",
       (select count(*)::int from drawings where status = 'pending') as "pendingDrawings"`,
  );
  return row ?? { pendingKits: 0, openReports: 0, pendingDrawings: 0 };
}

export async function overview(): Promise<Overview> {
  const [nav, totals, days] = await Promise.all([
    navCounts(),
    queryOne<{
      people: number;
      shirts: number;
      scans: number;
      cost: number;
      club_kept: number;
      club_of: number;
      season_kept: number;
      season_of: number;
    }>(
      // Scans are counted the same way the monthly limit counts them.
      `select (select count(*)::int from profiles) as people,
         (select count(*)::int from shirts) as shirts,
         count(*) filter (where status <> 'refunded' and created_at >= date_trunc('month', now()))::int as scans,
         coalesce(sum(cost_usd) filter (where created_at >= date_trunc('month', now())), 0)::float8 as cost,
         count(*) filter (where club_kept)::int as club_kept,
         count(club_kept)::int as club_of,
         count(*) filter (where season_kept)::int as season_kept,
         count(season_kept)::int as season_of
       from scans`,
    ),
    query<Overview["days"][number]>(
      `with days as (
         select generate_series((now() at time zone $1)::date - 29, (now() at time zone $1)::date, '1 day')::date as day
       )
       select day::text,
         (select count(*)::int from scans
          where status <> 'refunded' and (created_at at time zone $1)::date = day) as scans,
         (select count(*)::int from shirts where (created_at at time zone $1)::date = day) as shirts,
         (select count(*)::int from profiles where (created_at at time zone $1)::date = day) as people
       from days order by days.day`,
      [timeZone],
    ),
  ]);
  return {
    ...nav,
    people: totals?.people ?? 0,
    shirts: totals?.shirts ?? 0,
    scans: totals?.scans ?? 0,
    scanLimit: SCANS_PER_MONTH,
    costUsd: totals?.cost ?? 0,
    clubKept: { kept: totals?.club_kept ?? 0, of: totals?.club_of ?? 0 },
    seasonKept: { kept: totals?.season_kept ?? 0, of: totals?.season_of ?? 0 },
    days,
  };
}
