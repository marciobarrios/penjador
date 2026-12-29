"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { COLOR_NAMES, KIT_KINDS, PATTERNS, seasonLabel } from "@/lib/domain";
import type { KitKind } from "@/lib/domain";
import { canonicalMaker } from "@/lib/normalize";
import type { Result } from "@/lib/result";
import { adminAction, refuse } from "@/server/admin/guard";

const id = z.number().int().positive();
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((text) => (text === "" ? null : text))
    .nullable();

const kitSchema = z
  .object({
    id,
    clubId: id,
    seasonStart: z.number().int().min(1870).max(2100),
    seasonEnd: z.number().int(),
    kind: z.enum(KIT_KINDS),
    maker: optionalText(60),
    sponsor: optionalText(80),
    colors: z.array(z.enum(COLOR_NAMES)).max(3),
    pattern: z.enum(PATTERNS),
    referenceUrl: z
      .string()
      .trim()
      .max(500)
      .refine((url) => url === "" || (/^https?:\/\//.test(url) && URL.canParse(url)))
      .transform((url) => (url === "" ? null : url)),
  })
  .refine(({ seasonStart, seasonEnd }) => seasonEnd === seasonStart || seasonEnd === seasonStart + 1);
export type KitForm = z.input<typeof kitSchema>;

type Named = { id: number; club: string; season_start: number; season_end: number; kind: KitKind };
const labelOf = (kit: Named) => ({
  label: `${kit.club} ${seasonLabel(kit.season_start, kit.season_end)}`,
  kind: kit.kind,
});
const RETURNING = `returning id, (select name from clubs where clubs.id = kits.club_id) as club,
  season_start, season_end, kind`;

export async function saveKit(input: KitForm): Promise<Result<null>> {
  const result = await adminAction(kitSchema, input, async (kit, { db, log }) => {
    const club = await db.query("select 1 from clubs where id = $1", [kit.clubId]);
    if (club.rowCount !== 1) {
      refuse("not_found");
    }
    // Two entries of one season and kind are refused by the database: they have to be merged instead.
    const { rows } = await db.query<Named>(
      `update kits set club_id = $2, season_start = $3, season_end = $4, kind = $5, maker = $6, sponsor = $7,
         colors = $8, pattern = $9, reference_url = $10
       where id = $1 and status <> 'merged' ${RETURNING}`,
      [
        kit.id,
        kit.clubId,
        kit.seasonStart,
        kit.seasonEnd,
        kit.kind,
        kit.maker === null ? null : canonicalMaker(kit.maker),
        kit.sponsor,
        kit.colors,
        kit.pattern,
        kit.referenceUrl,
      ],
    );
    const [saved] = rows;
    if (saved === undefined) {
      return refuse("not_found");
    }
    await log("kit_update", `kit:${kit.id}`, labelOf(saved));
    return null;
  });
  if (result.ok) {
    revalidatePath("/", "layout");
  }
  return result;
}

export async function approveKits(ids: Array<number>): Promise<Result<{ approved: number }>> {
  const result = await adminAction(z.array(id).min(1).max(100), ids, async (chosen, { db, log }) => {
    const { rows } = await db.query<Named>(
      `update kits set status = 'approved' where id = any($1::int[]) and status = 'pending' ${RETURNING}`,
      [chosen],
    );
    for (const kit of rows) {
      await log("kit_approve", `kit:${kit.id}`, labelOf(kit));
    }
    return { approved: rows.length };
  });
  if (result.ok) {
    revalidatePath("/", "layout");
  }
  return result;
}

/**
 * Makes two entries of the same shirt one: the shirts of `source` move to `target`, and `source` stays only to
 * point there. Entries merged into `source` before now point to `target` too, so there are never chains.
 */
export async function mergeKits(sourceId: number, targetId: number): Promise<Result<null>> {
  const schema = z.object({ source: id, target: id }).refine(({ source, target }) => source !== target);
  const result = await adminAction(schema, { source: sourceId, target: targetId }, async (kits, { db, log }) => {
    // Locked in the order of their ids, so two merges cannot wait for each other. The lock also holds back
    // anybody hanging a new shirt on the one that is going away.
    const { rows } = await db.query<Named & { club_id: number; status: string }>(
      `select k.id, k.club_id, k.status, k.season_start, k.season_end, k.kind, c.name as club
       from kits k join clubs c on c.id = k.club_id where k.id = any($1::int[]) order by k.id for update of k`,
      [[kits.source, kits.target]],
    );
    const source = rows.find((kit) => kit.id === kits.source);
    const target = rows.find((kit) => kit.id === kits.target);
    if (source === undefined || target === undefined) {
      return refuse("not_found");
    }
    if (source.club_id !== target.club_id || source.status === "merged" || target.status === "merged") {
      return refuse("invalid");
    }
    // What the entry that stays did not know, it takes from the one that goes.
    await db.query(
      `update kits set maker = coalesce(kits.maker, gone.maker), sponsor = coalesce(kits.sponsor, gone.sponsor),
         reference_url = coalesce(kits.reference_url, gone.reference_url),
         colors = case when kits.colors = '{}' then gone.colors else kits.colors end
       from kits gone where kits.id = $2 and gone.id = $1`,
      [source.id, target.id],
    );
    await db.query("update shirts set kit_id = $2 where kit_id = $1", [source.id, target.id]);
    await db.query("update kits set merged_into = $2 where merged_into = $1", [source.id, target.id]);
    // Merged entries are left out of the one-per-season index, so this cannot collide with the target.
    await db.query("update kits set status = 'merged', merged_into = $2 where id = $1", [source.id, target.id]);
    await log("kit_merge", `kit:${source.id}`, {
      ...labelOf(source),
      into: `kit:${target.id}`,
      intoLabel: labelOf(target).label,
    });
    return null;
  });
  if (result.ok) {
    revalidatePath("/", "layout");
  }
  return result;
}
