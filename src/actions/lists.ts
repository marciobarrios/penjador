"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { VISIBILITIES } from "@/lib/domain";
import { done, fail, ok } from "@/lib/result";
import type { Result } from "@/lib/result";
import { query, queryOne, transaction } from "@/server/db";
import { getViewer } from "@/server/session";
import { VISIBLE_SHIRT } from "@/server/shirts";

const MAX_LISTS = 100;
const MAX_SHIRTS = 500;

const listSchema = z.object({
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500),
  visibility: z.enum(VISIBILITIES),
});
export type ListInput = z.input<typeof listSchema>;

/** Makes a list, with a first shirt in it when one is given. */
export async function createList(input: ListInput, shirtId: string | null = null): Promise<Result<{ id: string }>> {
  const viewer = await getViewer();
  if (viewer === null) {
    return fail("signed_out");
  }
  const parsed = listSchema.safeParse(input);
  if (!parsed.success || (shirtId !== null && !z.uuid().safeParse(shirtId).success)) {
    return fail("invalid");
  }
  const { title, description, visibility } = parsed.data;
  const id = await transaction(async (db) => {
    await db.query("select pg_advisory_xact_lock(hashtext('list:' || $1))", [viewer.id]);
    const { rows } = await db.query<{ id: string }>(
      `insert into lists (owner_id, title, description, visibility)
       select $1, $2, $3, $4 where (select count(*) from lists where owner_id = $1) < $5 returning id`,
      [viewer.id, title, description, visibility, MAX_LISTS],
    );
    const [list] = rows;
    if (list === undefined) {
      return null;
    }
    if (shirtId !== null) {
      await db.query(
        `insert into list_shirts (list_id, shirt_id)
         select $2, s.id from shirts s join profiles p on p.user_id = s.owner_id where s.id = $3 and ${VISIBLE_SHIRT}`,
        [viewer.id, list.id, shirtId],
      );
    }
    return list.id;
  });
  if (id === null) {
    return fail("invalid");
  }
  revalidatePath("/", "layout");
  return ok({ id });
}

export async function updateList(id: string, input: ListInput): Promise<Result<{ id: string }>> {
  const viewer = await getViewer();
  if (viewer === null) {
    return fail("signed_out");
  }
  const parsed = listSchema.safeParse(input);
  if (!parsed.success || !z.uuid().safeParse(id).success) {
    return fail("invalid");
  }
  const { title, description, visibility } = parsed.data;
  const updated = await queryOne(
    `update lists set title = $3, description = $4, visibility = case when hidden_at is null then $5 else 'private' end
     where id = $1 and owner_id = $2 returning id`,
    [id, viewer.id, title, description, visibility],
  );
  if (updated === null) {
    return fail("not_found");
  }
  revalidatePath("/", "layout");
  return ok({ id });
}

export async function deleteList(id: string): Promise<Result> {
  const viewer = await getViewer();
  if (viewer === null) {
    return fail("signed_out");
  }
  if (!z.uuid().safeParse(id).success) {
    return fail("invalid");
  }
  const deleted = await queryOne("delete from lists where id = $1 and owner_id = $2 returning id", [id, viewer.id]);
  if (deleted === null) {
    return fail("not_found");
  }
  revalidatePath("/", "layout");
  return done;
}

export async function setListShirt(listId: string, shirtId: string, isIn: boolean): Promise<Result> {
  const viewer = await getViewer();
  if (viewer === null) {
    return fail("signed_out");
  }
  if (!z.uuid().safeParse(listId).success || !z.uuid().safeParse(shirtId).success) {
    return fail("invalid");
  }
  const list = await queryOne<{ shirts: number }>(
    `select (select count(*)::int from list_shirts where list_id = l.id) as shirts
     from lists l where l.id = $1 and l.owner_id = $2`,
    [listId, viewer.id],
  );
  if (list === null) {
    return fail("not_found");
  }
  if (isIn) {
    const seen = await queryOne(
      `select 1 from shirts s join profiles p on p.user_id = s.owner_id where s.id = $2 and ${VISIBLE_SHIRT}`,
      [viewer.id, shirtId],
    );
    if (seen === null) {
      return fail("not_found");
    }
    if (list.shirts >= MAX_SHIRTS) {
      return fail("invalid");
    }
    await query("insert into list_shirts (list_id, shirt_id) values ($1, $2) on conflict do nothing", [
      listId,
      shirtId,
    ]);
  } else {
    await query("delete from list_shirts where list_id = $1 and shirt_id = $2", [listId, shirtId]);
  }
  revalidatePath("/", "layout");
  return done;
}
