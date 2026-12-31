import "server-only";
import type { ActivityEvent } from "@/lib/activity";
import { query, queryOne } from "./db";
import { PUBLIC_SHIRT, publicProfile } from "./visibility";

const SHIRT = `c.name as club_name, k.season_start, k.season_end`;
const KIT = `join kits k on k.id = s.kit_id join clubs c on c.id = k.club_id`;

/**
 * What happened to the person in $1: new followers, likes on their shirts, shirts of people they follow, and new
 * pictures of the shirts they have or want.
 */
const EVENTS = `
  select 'follow' as type, f.created_at as at, p.username, p.display_name, null::uuid as shirt_id,
    null as club_name, null::int as season_start, null::int as season_end
  from follows f join profiles p on p.user_id = f.follower_id
  where f.followed_id = $1 and ${publicProfile("p")}
  union all
  select 'like', l.created_at, p.username, p.display_name, s.id, ${SHIRT}
  from likes l join shirts s on s.id = l.shirt_id ${KIT} join profiles p on p.user_id = l.user_id
  where s.owner_id = $1 and l.user_id <> $1 and ${publicProfile("p")}
  union all
  select 'shirt', s.created_at, p.username, p.display_name, s.id, ${SHIRT}
  from follows f join shirts s on s.owner_id = f.followed_id ${KIT} join profiles p on p.user_id = s.owner_id
  where f.follower_id = $1 and s.state = 'owned' and s.created_at > f.created_at and ${PUBLIC_SHIRT}
  union all
  select 'drawing', kd.decided_at, null, null, s.id, ${SHIRT}
  from shirts s ${KIT} join kit_drawings kd on kd.kit_id = k.id and kd.status = 'approved'
  where s.owner_id = $1 and kd.decided_at > s.created_at`;

type Row = {
  type: ActivityEvent["type"];
  at: Date;
  username: string | null;
  display_name: string | null;
  shirt_id: string | null;
  club_name: string | null;
  season_start: number | null;
  season_end: number | null;
  is_new: boolean;
};

export async function activityOf(userId: string): Promise<Array<ActivityEvent>> {
  const rows = await query<Row>(
    `select e.*, e.at > me.notifications_seen_at as is_new
     from (${EVENTS}) e, (select notifications_seen_at from profiles where user_id = $1) me
     order by e.at desc limit 60`,
    [userId],
  );
  return rows.map((row) => ({
    type: row.type,
    at: row.at,
    isNew: row.is_new,
    actor:
      row.username === null || row.display_name === null
        ? null
        : { username: row.username, displayName: row.display_name },
    shirt:
      row.shirt_id === null || row.club_name === null || row.season_start === null || row.season_end === null
        ? null
        : { id: row.shirt_id, club: row.club_name, seasonStart: row.season_start, seasonEnd: row.season_end },
  }));
}

/** Counting stops here: the badge only says "9+". */
export async function unreadCount(userId: string): Promise<number> {
  const row = await queryOne<{ unread: number }>(
    `select count(*)::int as unread from (
       select 1 from (${EVENTS}) e
       where e.at > (select notifications_seen_at from profiles where user_id = $1) limit 10
     ) x`,
    [userId],
  );
  return row?.unread ?? 0;
}
