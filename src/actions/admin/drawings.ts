"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { seasonLabel } from "@/lib/domain";
import type { KitKind } from "@/lib/domain";
import { DRAWING_REQUESTS, drawingTag } from "@/lib/drawing";
import type { DrawingRequest } from "@/lib/drawing";
import type { Result } from "@/lib/result";
import { refuse, superadminAction } from "@/server/admin/guard";
import { forgetCachedPhotos } from "@/server/photos";

const decisionSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("approved") }),
  z.object({ status: z.literal("changes"), comment: z.string().trim().min(1).max(2000) }),
  /** Takes a decision back. The studio does not approve these pictures by itself after that. */
  z.object({ status: z.literal("pending") }),
]);
export type Decision = z.input<typeof decisionSchema>;

/** `version` is the one the person was looking at: if there is a newer one by then, nothing is decided. */
export async function decideDrawing(id: string, version: string, decision: Decision): Promise<Result<null>> {
  const schema = z.object({ id: z.string().max(100), version: z.string().max(16), decision: decisionSchema });
  const result = await superadminAction(schema, { id, version, decision }, async (chosen, { db, admin, log }) => {
    const { status } = chosen.decision;
    const comment = chosen.decision.status === "changes" ? chosen.decision.comment : "";
    const { rows } = await db.query<{ team: string; season: string; kind: KitKind }>(
      `update drawings set status = $3, comment = $4, is_automatic = false,
         automatic_version = case when $3 = 'pending' then version else automatic_version end,
         decided_by = case when $3 = 'pending' then null else $5::uuid end,
         decided_at = case when $3 = 'pending' then null else now() end
       where id = $1 and version = $2 returning team, season, kind`,
      [chosen.id, chosen.version, status, comment, admin.id],
    );
    const [drawing] = rows;
    if (drawing === undefined) {
      return refuse("outdated");
    }
    await log(`drawing_${status}`, `drawing:${chosen.id}`, {
      label: `${drawing.team} ${drawing.season}`,
      kind: drawing.kind,
    });
    return null;
  });
  if (result.ok) {
    if (decision.status !== "approved") {
      await forgetCachedPhotos(drawingTag(id));
    }
    revalidatePath("/admin", "layout");
  }
  return result;
}

/** Says which entries of the catalogue the studio draws next, which ones never, or takes that back. */
export async function decideRequests(kitIds: Array<number>, decision: DrawingRequest): Promise<Result<null>> {
  const schema = z.object({
    kitIds: z.array(z.number().int().positive()).min(1).max(100),
    decision: z.enum(DRAWING_REQUESTS),
  });
  const result = await superadminAction(schema, { kitIds, decision }, async (chosen, { db, admin, log }) => {
    const { rows } = await db.query<{ id: number; name: string; start: number; end: number; kind: KitKind }>(
      `select k.id, c.name, k.season_start as start, k.season_end as "end", k.kind
       from kits k join clubs c on c.id = k.club_id where k.id = any($1) and k.status <> 'merged' order by k.id`,
      [chosen.kitIds],
    );
    const ids = rows.map(({ id }) => id);
    if (chosen.decision === "open") {
      await db.query("delete from drawing_requests where kit_id = any($1)", [ids]);
    } else {
      await db.query(
        `insert into drawing_requests (kit_id, decision, decided_by) select id, $2, $3 from unnest($1::int[]) as id
         on conflict (kit_id) do update set decision = $2, decided_by = $3, decided_at = now()`,
        [ids, chosen.decision, admin.id],
      );
    }
    for (const { id, name, start, end, kind } of rows) {
      await log(`request_${chosen.decision}`, `kit:${id}`, { label: `${name} ${seasonLabel(start, end)}`, kind });
    }
    return null;
  });
  if (result.ok) {
    revalidatePath("/admin", "layout");
  }
  return result;
}
