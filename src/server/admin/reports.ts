import "server-only";
import type { ReportTarget } from "@/lib/domain";
import { paged } from "./paging";
import { photoColumn, FIRST_PHOTO } from "./photos";
import type { AdminPhoto } from "./photos";

export type Report = {
  id: number;
  targetType: ReportTarget;
  targetId: string;
  reason: "wrong_data" | "offensive" | "not_theirs" | "other";
  note: string;
  reporter: { id: string; username: string } | null;
  createdAt: Date;
  resolvedAt: Date | null;
  resolvedBy: string | null;
  /** Null when what was reported no longer exists. */
  target: {
    /** Null for something private: its name is not for admins either. */
    label: string | null;
    isPublic: boolean;
    /** An admin made it private: the owner cannot make it public again. */
    isHidden: boolean;
    owner: { id: string; username: string; isSuspended: boolean } | null;
    href: string | null;
  } | null;
  photo: AdminPhoto;
};

/** "1998-99" or "2004", as `seasonLabel` writes it. */
const season = (kit: string) => `case when ${kit}.season_end = ${kit}.season_start then ${kit}.season_start::text
  else ${kit}.season_start || '-' || lpad((${kit}.season_end % 100)::text, 2, '0') end`;

const owner = `jsonb_build_object('id', op.user_id, 'username', op.username, 'isSuspended', op.suspended_at is not null)`;

/** `target_id` is text: each kind of target is looked up in its own table. */
export async function listReports(filters: { status: "open" | "resolved"; page: number }, viewerId: string) {
  return paged<Report>(
    `select r.id, r.target_type as "targetType", r.target_id as "targetId", r.reason, r.note,
       r.created_at as "createdAt", r.resolved_at as "resolvedAt", a.username as "resolvedBy",
       case when rp.user_id is null then null
         else jsonb_build_object('id', rp.user_id, 'username', rp.username) end as reporter,
       case r.target_type
         when 'shirt' then case when s.id is not null then jsonb_build_object(
           'label', case when s.visibility = 'public' and op.visibility = 'public' and op.suspended_at is null
             then c.name || ' ' || ${season("k")} end,
           'isPublic', s.visibility = 'public', 'isHidden', s.hidden_at is not null, 'owner', ${owner},
           'href', case when s.visibility = 'public' and op.visibility = 'public' and op.suspended_at is null
             then '/shirt/' || s.id end) end
         when 'list' then case when l.id is not null then jsonb_build_object(
           'label', case when l.visibility = 'public' and op.visibility = 'public' and op.suspended_at is null
             then l.title end,
           'isPublic', l.visibility = 'public', 'isHidden', l.hidden_at is not null, 'owner', ${owner}, 'href', null) end
         when 'profile' then case when op.user_id is not null then jsonb_build_object(
           'label', '@' || op.username, 'isPublic', op.visibility = 'public', 'isHidden', false, 'owner', ${owner},
           'href', '/admin/people/' || op.user_id) end
         when 'kit' then case when rk.id is not null then jsonb_build_object(
           'label', rc.name || ' ' || ${season("rk")}, 'isPublic', true, 'isHidden', false, 'owner', null,
           'href', '/admin/catalogue/' || rk.id) end
       end as target,
       ${photoColumn("$2")}
     from reports r
     left join profiles rp on rp.user_id = r.reporter_id
     left join profiles a on a.user_id = r.resolved_by
     left join shirts s on r.target_type = 'shirt' and s.id::text = r.target_id
     left join kits k on k.id = s.kit_id
     left join clubs c on c.id = k.club_id
     left join lists l on r.target_type = 'list' and l.id::text = r.target_id
     left join profiles op on op.user_id = coalesce(s.owner_id, l.owner_id)
       or (r.target_type = 'profile' and op.user_id::text = r.target_id)
     left join kits rk on r.target_type = 'kit' and rk.id::text = r.target_id
     left join clubs rc on rc.id = rk.club_id
     left join lateral (${FIRST_PHOTO}) ph on true
     where (r.resolved_at is null) = ($1 = 'open')
     order by coalesce(r.resolved_at, r.created_at) desc, r.id desc`,
    [filters.status, viewerId],
    filters.page,
  );
}
