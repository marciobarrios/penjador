"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { newInviteCode } from "@/lib/invite-code";
import type { Result } from "@/lib/result";
import { adminAction, refuse } from "@/server/admin/guard";

const inviteSchema = z.object({
  note: z.string().trim().max(120),
  role: z.enum(["member", "admin"]),
  maxUses: z.number().int().min(1).max(500),
  /** Null for a link that does not run out. */
  days: z.number().int().min(1).max(365).nullable(),
});
export type InviteForm = z.input<typeof inviteSchema>;

export async function createInvite(input: InviteForm): Promise<Result<{ code: string }>> {
  const result = await adminAction(inviteSchema, input, async (invite, { db, admin, log }) => {
    const code = newInviteCode();
    await db.query(
      `insert into invites (code, note, role, max_uses, expires_at, created_by)
       values ($1, $2, $3, $4, now() + make_interval(days => $5), $6)`,
      [code, invite.note, invite.role, invite.maxUses, invite.days, admin.id],
    );
    await log("invite_create", `invite:${code}`, { label: invite.note || code, role: invite.role });
    return { code };
  });
  if (result.ok) {
    revalidatePath("/admin", "layout");
  }
  return result;
}

export async function revokeInvite(code: string): Promise<Result<null>> {
  const result = await adminAction(z.string().min(1).max(40), code, async (chosen, { db, log }) => {
    const { rows } = await db.query<{ note: string }>(
      "update invites set revoked_at = now() where code = $1 and revoked_at is null returning note",
      [chosen],
    );
    const [invite] = rows;
    if (invite === undefined) {
      return refuse("not_found");
    }
    await log("invite_revoke", `invite:${chosen}`, { label: invite.note || chosen });
    return null;
  });
  if (result.ok) {
    revalidatePath("/admin", "layout");
  }
  return result;
}
