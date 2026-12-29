"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Result } from "@/lib/result";
import { adminAction, refuse } from "@/server/admin/guard";
import { changeSuspension } from "@/server/admin/people";
import { forgetCachedPhotos, ownerTag, shirtTag } from "@/server/photos";

/** `done` closes a report that was dealt with elsewhere, such as wrong data corrected in the catalogue. */
const schema = z.object({
  id: z.number().int().positive(),
  resolution: z.enum(["dismiss", "done", "hide", "suspend"]),
});
export type Resolution = z.input<typeof schema>["resolution"];

/** The owner cannot undo it: `hidden_at` keeps it private until an admin says otherwise. */
const HIDE = {
  shirt: "update shirts set visibility = 'private', hidden_at = now() where id::text = $1",
  list: "update lists set visibility = 'private', hidden_at = now() where id::text = $1",
};
const ALLOW = {
  shirt: "update shirts set hidden_at = null where id::text = $1 and hidden_at is not null",
  list: "update lists set hidden_at = null where id::text = $1 and hidden_at is not null",
};
const OWNERS = {
  shirt: "select owner_id as id from shirts where id::text = $1",
  list: "select owner_id as id from lists where id::text = $1",
  profile: "select user_id as id from profiles where user_id::text = $1",
};

export async function resolveReport(reportId: number, resolution: Resolution): Promise<Result<null>> {
  let stale: string | null = null;
  const result = await adminAction(schema, { id: reportId, resolution }, async (data, change) => {
    const { db, admin, log } = change;
    const found = await db.query<{ target_type: "shirt" | "profile" | "list" | "kit"; target_id: string }>(
      "select target_type, target_id from reports where id = $1 and resolved_at is null for update",
      [data.id],
    );
    const [report] = found.rows;
    if (report === undefined) {
      return refuse("not_found");
    }
    const { target_type: type, target_id: target } = report;
    if (data.resolution === "hide") {
      if (type !== "shirt" && type !== "list") {
        return refuse("invalid");
      }
      const { rowCount } = await db.query(HIDE[type], [target]);
      if (rowCount !== 1) {
        return refuse("not_found");
      }
      stale = type === "shirt" ? shirtTag(target) : null;
    }
    if (data.resolution === "suspend") {
      if (type === "kit") {
        return refuse("invalid");
      }
      const { rows } = await db.query<{ id: string }>(OWNERS[type], [target]);
      const [owner] = rows;
      if (owner === undefined) {
        return refuse("not_found");
      }
      await changeSuspension(change, owner.id, true);
      stale = ownerTag(owner.id);
    }
    // Hiding or suspending answers every open report about the same thing. The other two only this one.
    const answersAll = data.resolution === "hide" || data.resolution === "suspend";
    await db.query(
      `update reports set resolved_at = now(), resolved_by = $2
       where resolved_at is null and (id = $1 or ($3 and target_type = $4 and target_id = $5))`,
      [data.id, admin.id, answersAll, type, target],
    );
    await log("report_resolve", `report:${data.id}`, {
      label: `#${data.id}`,
      resolution: data.resolution,
      about: `${type}:${target}`,
    });
    return null;
  });
  if (result.ok) {
    if (stale !== null) {
      await forgetCachedPhotos(stale);
    }
    revalidatePath("/", "layout");
  }
  return result;
}

/** Lets the owner make public again what an admin hid when they resolved this report. It stays private until then. */
export async function allowPublic(reportId: number): Promise<Result<null>> {
  const result = await adminAction(z.number().int().positive(), reportId, async (id, { db, log }) => {
    const { rows } = await db.query<{ target_type: string; target_id: string }>(
      "select target_type, target_id from reports where id = $1 and resolved_at is not null",
      [id],
    );
    const [report] = rows;
    if (report === undefined || (report.target_type !== "shirt" && report.target_type !== "list")) {
      return refuse("not_found");
    }
    const { rowCount } = await db.query(ALLOW[report.target_type], [report.target_id]);
    if (rowCount !== 1) {
      return refuse("not_found");
    }
    await log("report_resolve", `report:${id}`, {
      label: `#${id}`,
      resolution: "allow",
      about: `${report.target_type}:${report.target_id}`,
    });
    return null;
  });
  if (result.ok) {
    revalidatePath("/", "layout");
  }
  return result;
}
