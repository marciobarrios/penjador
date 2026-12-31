import "server-only";
import type { KitKind } from "@/lib/domain";
import type { DrawingFilter, DrawingPhoto, DrawingStatus } from "@/lib/drawing";
import { query, queryOne } from "../db";

export type DrawingSummary = {
  id: string;
  team: string;
  season: string;
  kind: KitKind;
  version: string;
  photos: Array<DrawingPhoto>;
  status: DrawingStatus;
  /** Approved by the studio after two independent reviews, and not by a person. */
  isAutomatic: boolean;
};
export type DrawingDetail = DrawingSummary & {
  notes: Array<string>;
  sources: Array<string>;
  /** What was asked for. It stays while a new version waits, to check that it was done. */
  comment: string;
  decidedAt: Date | null;
  previous: string | null;
  next: string | null;
  /** The one to look at after this, or null when none is left. */
  nextPending: string | null;
};

const AUTOMATIC = "(status = 'approved' and decided_by is null and automatic_version is not distinct from version)";
const SUMMARY = `id, team, season, kind, version, photos, status, ${AUTOMATIC} as "isAutomatic"`;
/** Alphabetical, so that they stay where they were while they are being decided. */
const ORDER = "order by team, season, id";

export async function listDrawings(filter: DrawingFilter): Promise<Array<DrawingSummary>> {
  return query<DrawingSummary>(
    `select ${SUMMARY} from drawings
     where $1 = 'all' or status = $1 or ($1 = 'automatic' and ${AUTOMATIC}) ${ORDER}`,
    [filter],
  );
}

export async function countDrawings(): Promise<Record<Exclude<DrawingFilter, "all">, number>> {
  const rows = await query<{ status: DrawingStatus; count: number; automatic: number }>(
    `select status, count(*)::int as count, (count(*) filter (where ${AUTOMATIC}))::int as automatic
     from drawings group by status`,
  );
  const automatic = rows.reduce((sum, row) => sum + row.automatic, 0);
  return {
    pending: 0,
    changes: 0,
    approved: 0,
    automatic,
    ...Object.fromEntries(rows.map((row) => [row.status, row.count])),
  };
}

export async function getDrawing(id: string): Promise<DrawingDetail | null> {
  return queryOne<DrawingDetail>(
    `with placed as (
       select *, row_number() over (${ORDER}) as place, lag(id) over (${ORDER}) as previous,
         lead(id) over (${ORDER}) as next
       from drawings
     )
     select ${SUMMARY}, notes, sources, comment, decided_at as "decidedAt", previous, next,
       (select other.id from placed other where other.status = 'pending' and other.id <> placed.id
        order by other.place < placed.place, other.place limit 1) as "nextPending"
     from placed where id = $1`,
    [id],
  );
}
