"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { done, fail } from "@/lib/result";
import type { Result } from "@/lib/result";
import { query, queryOne } from "@/server/db";
import { getViewer } from "@/server/session";
import { VISIBLE_SHIRT } from "@/server/shirts";
import { publicProfile } from "@/server/visibility";

const username = z.string().trim().toLowerCase().max(24);

export async function setFollow(name: string, isFollowing: boolean): Promise<Result> {
  const viewer = await getViewer();
  if (viewer === null) {
    return fail("signed_out");
  }
  const parsed = username.safeParse(name);
  if (!parsed.success) {
    return fail("invalid");
  }
  if (isFollowing) {
    const followed = await queryOne<{ user_id: string }>(
      `select user_id from profiles p where username = $1 and user_id <> $2 and ${publicProfile("p")}`,
      [parsed.data, viewer.id],
    );
    if (followed === null) {
      return fail("not_found");
    }
    await query("insert into follows (follower_id, followed_id) values ($1, $2) on conflict do nothing", [
      viewer.id,
      followed.user_id,
    ]);
  } else {
    // Says nothing about whether the other profile is still there.
    await query(
      "delete from follows where follower_id = $1 and followed_id = (select user_id from profiles where username = $2)",
      [viewer.id, parsed.data],
    );
  }
  revalidatePath("/", "layout");
  return done;
}

export async function setLike(shirtId: string, isLiked: boolean): Promise<Result> {
  const viewer = await getViewer();
  if (viewer === null) {
    return fail("signed_out");
  }
  if (!z.uuid().safeParse(shirtId).success) {
    return fail("invalid");
  }
  if (isLiked) {
    const seen = await queryOne(
      `select 1 from shirts s join profiles p on p.user_id = s.owner_id where s.id = $2 and ${VISIBLE_SHIRT}`,
      [viewer.id, shirtId],
    );
    if (seen === null) {
      return fail("not_found");
    }
    await query("insert into likes (user_id, shirt_id) values ($1, $2) on conflict do nothing", [viewer.id, shirtId]);
  } else {
    await query("delete from likes where user_id = $1 and shirt_id = $2", [viewer.id, shirtId]);
  }
  revalidatePath("/", "layout");
  return done;
}

export async function markActivitySeen(): Promise<Result> {
  const viewer = await getViewer();
  if (viewer === null) {
    return fail("signed_out");
  }
  await query("update profiles set notifications_seen_at = now() where user_id = $1", [viewer.id]);
  revalidatePath("/", "layout");
  return done;
}
