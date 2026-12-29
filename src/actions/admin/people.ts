"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Result } from "@/lib/result";
import { adminAction } from "@/server/admin/guard";
import { changeRole, changeSuspension } from "@/server/admin/people";
import { forgetCachedPhotos, ownerTag } from "@/server/photos";

export async function setSuspended(userId: string, isSuspended: boolean): Promise<Result<null>> {
  const schema = z.object({ userId: z.uuid(), isSuspended: z.boolean() });
  const result = await adminAction(schema, { userId, isSuspended }, async (data, change) => {
    await changeSuspension(change, data.userId, data.isSuspended);
    return null;
  });
  if (result.ok) {
    await forgetCachedPhotos(ownerTag(userId));
    revalidatePath("/", "layout");
  }
  return result;
}

export async function setRole(userId: string, role: "member" | "admin"): Promise<Result<null>> {
  const schema = z.object({ userId: z.uuid(), role: z.enum(["member", "admin"]) });
  const result = await adminAction(schema, { userId, role }, async (data, change) => {
    await changeRole(change, data.userId, data.role);
    return null;
  });
  if (result.ok) {
    revalidatePath("/", "layout");
  }
  return result;
}
