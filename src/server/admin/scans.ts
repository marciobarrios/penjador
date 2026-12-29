import "server-only";
import type { CrossCheck } from "@/lib/cross-check";
import type { KitKind } from "@/lib/domain";
import { paged } from "./paging";
import { photoColumn } from "./photos";
import type { AdminPhoto } from "./photos";

export const SCAN_FILTERS = ["all", "done", "corrected", "unsaved", "failed", "refunded", "running"] as const;
export type ScanFilter = (typeof SCAN_FILTERS)[number];

export type Scan = {
  id: string;
  status: "running" | "done" | "failed" | "refunded";
  /**
   * Null when the account is gone, or "private" when this did not end in a public shirt: the reading is needed to
   * know how good the AI is, but whose it is would tell what somebody keeps to themselves.
   */
  person: { id: string; username: string } | "private" | null;
  model: string | null;
  costUsd: number;
  durationMs: number | null;
  createdAt: Date;
  /** What the model read. Null when it never answered. */
  read: {
    isShirt: boolean;
    team: string | null;
    season: number | null;
    kind: KitKind | null;
    maker: string | null;
    sponsor: string | null;
    check: CrossCheck;
  } | null;
  clubKept: boolean | null;
  seasonKept: boolean | null;
  /** What was saved, only while the shirt is public. */
  saved: { shirtId: string; club: string; seasonStart: number; seasonEnd: number; kind: KitKind } | null;
  isSaved: boolean;
  photo: AdminPhoto;
};

export async function listScans(filters: { filter: ScanFilter; page: number }, viewerId: string) {
  return paged<Scan>(
    `select sc.id, sc.status, sc.model, sc.cost_usd::float8 as "costUsd",
       sc.duration_ms as "durationMs", sc.created_at as "createdAt",
       case when p.user_id is null then null
         when p.user_id = $1 or (s.visibility = 'public' and op.visibility = 'public' and op.suspended_at is null)
           then jsonb_build_object('id', p.user_id, 'username', p.username)
         else to_jsonb('private'::text) end as person,
       case when sc.result is null then null else jsonb_build_object(
         'isShirt', sc.result -> 'isShirt',
         'team', coalesce(sc.result -> 'club' ->> 'name', sc.result ->> 'teamName'),
         'season', sc.result -> 'season', 'kind', sc.result -> 'kind', 'maker', sc.result -> 'maker',
         'sponsor', sc.result -> 'sponsor', 'check', sc.result -> 'check') end as read,
       sc.club_kept as "clubKept", sc.season_kept as "seasonKept", s.id is not null as "isSaved",
       case when s.visibility = 'public' and op.visibility = 'public' and op.suspended_at is null then
         jsonb_build_object('shirtId', s.id, 'club', c.name, 'seasonStart', k.season_start,
           'seasonEnd', k.season_end, 'kind', k.kind) end as saved,
       ${photoColumn("$1")}
     from scans sc
     left join profiles p on p.user_id = sc.user_id
     left join photos ph on ph.id = sc.photo_id
     left join shirts s on s.id = sc.shirt_id
     left join profiles op on op.user_id = coalesce(s.owner_id, ph.owner_id)
     left join kits k on k.id = s.kit_id
     left join clubs c on c.id = k.club_id
     where case $2
       when 'all' then true
       when 'corrected' then sc.club_kept = false or sc.season_kept = false
       when 'unsaved' then sc.status = 'done' and sc.club_kept is null
       else sc.status = $2 end
     order by sc.created_at desc, sc.id`,
    [viewerId, filters.filter],
    filters.page,
  );
}
