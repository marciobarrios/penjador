import "server-only";
import { toColors, toPattern } from "@/lib/domain";
import type { Color, KitKind, Pattern } from "@/lib/domain";
import type { DrawingRequest } from "@/lib/drawing";
import { query, queryOne } from "../db";

export type QueuedKit = {
  id: number;
  slug: string;
  clubName: string;
  seasonStart: number;
  seasonEnd: number;
  kind: KitKind;
  maker: string | null;
  sponsor: string | null;
  colors: Array<Color>;
  pattern: Pattern;
  /** Who has it or wants it. */
  people: number;
  /** Photos of real ones that their owners let the studio look at. */
  lent: Array<{ id: string; ownerId: string }>;
};

/**
 * Entries that somebody has or wants and the studio has not drawn, `r` being what was decided about them. An entry
 * leaves by itself once its picture is pushed.
 */
const QUEUE = `from kits k
  join clubs c on c.id = k.club_id
  join shirts s on s.kit_id = k.id
  left join drawing_requests r on r.kit_id = k.id
  where k.status <> 'merged' and k.kind in ('home', 'away', 'third')
    and not exists (select 1 from kit_drawings kd where kd.kit_id = k.id)`;

/** The most asked for first. */
export async function drawingQueue(show: DrawingRequest, limit = 100): Promise<Array<QueuedKit>> {
  const rows = await query<Omit<QueuedKit, "colors" | "pattern"> & { colors: Array<string>; pattern: string }>(
    `select k.id, k.slug, c.name as "clubName", k.season_start as "seasonStart", k.season_end as "seasonEnd", k.kind,
       k.maker, k.sponsor, k.colors, k.pattern, count(distinct s.owner_id)::int as people,
       (select coalesce(jsonb_agg(jsonb_build_object('id', ph.id, 'ownerId', ph.owner_id) order by ph.created_at), '[]')
        from photos ph join shirts lent on lent.id = ph.shirt_id join profiles p on p.user_id = lent.owner_id
        where lent.kit_id = k.id and lent.lends_photos and lent.hidden_at is null and p.suspended_at is null) as lent
     ${QUEUE} and coalesce(r.decision, 'open') = $1
     group by k.id, c.name
     order by people desc, min(s.created_at), k.id
     limit $2`,
    [show, limit],
  );
  return rows.map((row) => ({ ...row, colors: toColors(row.colors), pattern: toPattern(row.pattern) }));
}

export async function countQueue(): Promise<Record<DrawingRequest, number>> {
  const row = await queryOne<Record<DrawingRequest, number>>(
    `select count(distinct k.id) filter (where r.decision is null)::int as open,
       count(distinct k.id) filter (where r.decision = 'next')::int as next,
       count(distinct k.id) filter (where r.decision = 'never')::int as never
     ${QUEUE}`,
  );
  return row ?? { open: 0, next: 0, never: 0 };
}
