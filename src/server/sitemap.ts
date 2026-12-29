import "server-only";
import { VISIBLE_KIT } from "./catalog";
import { query } from "./db";
import { PUBLIC_SHIRT, publicProfile } from "./visibility";

/**
 * Paths of everything a visitor who is not signed in can open. $1 is that visitor: nobody.
 * A sitemap holds 50 000 addresses, far more than the beta has.
 */
export async function publicPaths(): Promise<Array<string>> {
  const rows = await query<{ path: string }>(
    `select '/@' || p.username as path from profiles p where ${publicProfile("p")}
     union all
     select '/shirt/' || s.id from shirts s join profiles p on p.user_id = s.owner_id where ${PUBLIC_SHIRT}
     union all
     select '/lists/' || l.id from lists l join profiles o on o.user_id = l.owner_id
       where l.visibility = 'public' and ${publicProfile("o")}
     union all
     select '/kits/' || k.slug from kits k where ${VISIBLE_KIT}
     union all
     select '/clubs/' || c.slug from clubs c where exists (select 1 from kits k where k.club_id = c.id and ${VISIBLE_KIT})
     limit 49000`,
    [null],
  );
  return rows.map((row) => row.path);
}
