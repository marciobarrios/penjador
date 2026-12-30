"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { KitKind } from "@/lib/domain";
import type { Result } from "@/lib/result";
import { refuse, superadminAction } from "@/server/admin/guard";

const decisionSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("approved") }),
  z.object({ status: z.literal("changes"), comment: z.string().trim().min(1).max(2000) }),
  /** Takes a decision back. */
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
      `update drawings set status = $3, comment = $4,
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
    revalidatePath("/admin", "layout");
  }
  return result;
}
