import "server-only";
import type { Visibility } from "@/lib/domain";
import { queryOne } from "./db";

export type Profile = {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  visibility: Visibility;
  createdAt: Date;
};

/** A profile the viewer may open. Private and suspended ones look as if they did not exist. */
export async function getProfile(username: string, viewerId: string | null): Promise<Profile | null> {
  const row = await queryOne<{
    user_id: string;
    username: string;
    display_name: string;
    bio: string;
    visibility: Visibility;
    created_at: Date;
  }>(
    `select user_id, username, display_name, bio, visibility, created_at from profiles
     where username = lower($1) and (user_id = $2 or (visibility = 'public' and suspended_at is null))`,
    [username, viewerId],
  );
  return row === null
    ? null
    : {
        id: row.user_id,
        username: row.username,
        displayName: row.display_name,
        bio: row.bio,
        visibility: row.visibility,
        createdAt: row.created_at,
      };
}
