import "server-only";
import type { BadgeFact } from "@/lib/badges";
import { query } from "./db";
import { VISIBLE_SHIRT } from "./shirts";

/** The shirts someone owns, as far as the viewer may see them, so a private one never earns a public badge. */
export async function badgeFacts(ownerId: string, viewerId: string | null): Promise<Array<BadgeFact>> {
  return query<BadgeFact>(
    `select c.id as "clubId", c.kind = 'national' as "isNational", c.country, k.season_start as season, k.kind,
       k.maker, s.version
     from shirts s
     join profiles p on p.user_id = s.owner_id
     join kits k on k.id = s.kit_id
     join clubs c on c.id = k.club_id
     where s.owner_id = $2 and s.state = 'owned' and ${VISIBLE_SHIRT}`,
    [viewerId, ownerId],
  );
}
