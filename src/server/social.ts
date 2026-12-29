import "server-only";
import type { Person } from "@/lib/social";
import { query, queryOne } from "./db";
import { publicProfile } from "./visibility";

export type FollowInfo = { followers: number; following: number; isFollowing: boolean };

/** Private and suspended profiles count nowhere, except for their own owner. */
const seen = (alias: string) => `(${alias}.user_id = $1 or ${publicProfile(alias)})`;

export async function followInfo(profileId: string, viewerId: string | null): Promise<FollowInfo> {
  const row = await queryOne<{ followers: number; following: number; is_following: boolean }>(
    `select
       (select count(*)::int from follows f join profiles p on p.user_id = f.follower_id
         where f.followed_id = $2 and ${seen("p")}) as followers,
       (select count(*)::int from follows f join profiles p on p.user_id = f.followed_id
         where f.follower_id = $2 and ${seen("p")}) as following,
       exists (select 1 from follows where follower_id = $1 and followed_id = $2) as is_following`,
    [viewerId, profileId],
  );
  return {
    followers: row?.followers ?? 0,
    following: row?.following ?? 0,
    isFollowing: row?.is_following ?? false,
  };
}

type PersonRow = { username: string; display_name: string; bio: string; shirts: number };

/** Columns of a person, counting only the shirts the viewer ($1) may see. */
export const PERSON_COLUMNS = `p.username, p.display_name, p.bio,
  (select count(*)::int from shirts s where s.owner_id = p.user_id and s.state = 'owned'
    and (s.owner_id = $1 or (s.visibility = 'public' and ${publicProfile("p")}))) as shirts`;

export const toPerson = (row: PersonRow): Person => ({
  username: row.username,
  displayName: row.display_name,
  bio: row.bio,
  shirts: row.shirts,
});

/** Who follows a profile, or whom it follows, newest first. */
export async function peopleAround(
  profileId: string,
  side: "followers" | "following",
  viewerId: string | null,
): Promise<Array<Person>> {
  const [mine, theirs] = side === "followers" ? ["followed_id", "follower_id"] : ["follower_id", "followed_id"];
  const rows = await query<PersonRow>(
    `select ${PERSON_COLUMNS} from follows f join profiles p on p.user_id = f.${theirs}
     where f.${mine} = $2 and ${seen("p")}
     order by f.created_at desc limit 200`,
    [viewerId, profileId],
  );
  return rows.map((row) => toPerson(row));
}
