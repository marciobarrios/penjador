"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { COLOR_NAMES, CONDITIONS, KIT_KINDS, PATTERNS, SHIRT_STATES, VERSIONS, VISIBILITIES } from "@/lib/domain";

import { done, fail, ok } from "@/lib/result";
import type { Result } from "@/lib/result";
import type { SavedKit } from "@/lib/shirt";
import { searchClubs } from "@/server/clubs";
import type { Club } from "@/server/clubs";
import { transaction } from "@/server/db";
import type { Db } from "@/server/db";
import { dropUnusedKit, findOrCreateKit } from "@/server/kits";
import { forgetCachedPhotos, shirtTag } from "@/server/photos";
import { getViewer } from "@/server/session";
import { deletePhotos } from "@/server/storage";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((text) => (text === "" ? null : text))
    .nullable();

const shirtSchema = z
  .object({
    clubId: z.number().int().positive(),
    seasonStart: z.number().int().min(1870).max(2100),
    seasonEnd: z.number().int(),
    kind: z.enum(KIT_KINDS),
    maker: optionalText(60),
    sponsor: optionalText(80),
    colors: z.array(z.enum(COLOR_NAMES)).max(3),
    pattern: z.enum(PATTERNS),
    state: z.enum(SHIRT_STATES),
    visibility: z.enum(VISIBILITIES),
    player: optionalText(60),
    number: optionalText(4),
    size: optionalText(12),
    condition: z.enum(CONDITIONS).nullable(),
    version: z.enum(VERSIONS).nullable(),
    isSigned: z.boolean(),
    isLimited: z.boolean(),
    longSleeves: z.boolean(),
    lendsPhotos: z.boolean(),
    labelCode: optionalText(40),
    notes: z.string().trim().max(2000),
    priceCents: z.number().int().min(0).max(100_000_000).nullable(),
    boughtOn: z.iso.date().nullable(),
    photos: z.array(z.object({ id: z.uuid(), useCutout: z.boolean().nullable() })).max(8),
  })
  .refine(({ seasonStart, seasonEnd }) => seasonEnd === seasonStart || seasonEnd === seasonStart + 1);
export type ShirtInput = z.input<typeof shirtSchema>;
type ParsedShirt = z.output<typeof shirtSchema>;

const shirtValues = (kitId: number, shirt: ParsedShirt) => [
  kitId,
  shirt.state,
  shirt.visibility,
  shirt.player,
  shirt.number,
  shirt.size,
  shirt.condition,
  shirt.version,
  shirt.longSleeves,
  shirt.labelCode,
  shirt.notes,
  shirt.priceCents,
  shirt.boughtOn,
  shirt.lendsPhotos,
  shirt.isSigned,
  shirt.isLimited,
];

/** Attaches the person's own photos to the shirt, and only those. */
async function attachPhotos(db: Db, shirtId: string, ownerId: string, photos: ParsedShirt["photos"]): Promise<void> {
  await db.query(
    `update photos ph set shirt_id = $1, use_cutout = coalesce(chosen.use_cutout, ph.use_cutout) and ph.cutout_width is not null
     from unnest($3::uuid[], $4::boolean[]) as chosen (id, use_cutout)
     where ph.id = chosen.id and ph.owner_id = $2 and (ph.shirt_id is null or ph.shirt_id = $1)`,
    [shirtId, ownerId, photos.map(({ id }) => id), photos.map(({ useCutout }) => useCutout)],
  );
}

type SavedShirt = { id: string; kit: SavedKit };

/** Saves a new shirt. `scanId` ties it to the AI reading it came from, to measure how often that was right. */
export async function addShirt(input: ShirtInput, scanId: string | null): Promise<Result<SavedShirt>> {
  const viewer = await getViewer();
  if (viewer === null) {
    return fail("signed_out");
  }
  const parsed = shirtSchema.safeParse(input);
  if (!parsed.success || (scanId !== null && !z.uuid().safeParse(scanId).success)) {
    return fail("invalid");
  }
  const shirt = parsed.data;
  const saved = await transaction(async (db) => {
    const kit = await findOrCreateKit(db, shirt, viewer.id);
    if (kit === null) {
      return null;
    }
    const { rows } = await db.query<{ id: string }>(
      `insert into shirts (kit_id, state, visibility, player, number, size, condition, version, long_sleeves,
         label_code, notes, price_cents, bought_on, lends_photos, is_signed, is_limited, owner_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17) returning id`,
      [...shirtValues(kit.id, shirt), viewer.id],
    );
    const shirtId = rows[0].id;
    await attachPhotos(db, shirtId, viewer.id, shirt.photos);
    await db.query(
      `update scans set shirt_id = $1,
         club_kept = coalesce((result -> 'club' ->> 'id')::int = $4, false),
         season_kept = coalesce((result ->> 'season')::int = $5, false)
       where id = $2 and user_id = $3`,
      [shirtId, scanId, viewer.id, shirt.clubId, shirt.seasonStart],
    );
    // In a new shirt an empty field only means the person does not know, and the AI is vague about colours and patterns.
    const kept = kit.kept.filter(
      (field) =>
        (field === "maker" && shirt.maker !== null) ||
        (field === "sponsor" && shirt.sponsor !== null) ||
        field === "singleYear",
    );
    return { id: shirtId, kit: { slug: kit.slug, kept } };
  });
  if (saved === null) {
    return fail("not_found");
  }
  revalidatePath("/", "layout");
  return ok(saved);
}

export async function updateShirt(id: string, input: ShirtInput): Promise<Result<SavedShirt>> {
  const viewer = await getViewer();
  if (viewer === null) {
    return fail("signed_out");
  }
  const parsed = shirtSchema.safeParse(input);
  if (!parsed.success || !z.uuid().safeParse(id).success) {
    return fail("invalid");
  }
  const shirt = parsed.data;
  const saved = await transaction(async (db) => {
    const current = await db.query<{ kit_id: number }>("select kit_id from shirts where id = $1 and owner_id = $2", [
      id,
      viewer.id,
    ]);
    const [before] = current.rows;
    if (before === undefined) {
      return null;
    }
    const kit = await findOrCreateKit(db, shirt, viewer.id);
    if (kit === null) {
      return null;
    }
    await db.query(
      `update shirts set kit_id = $1, state = $2,
         visibility = case when hidden_at is null then $3 else 'private' end, player = $4, number = $5, size = $6,
         condition = $7, version = $8, long_sleeves = $9, label_code = $10, notes = $11, price_cents = $12,
         bought_on = $13, lends_photos = $14, is_signed = $15, is_limited = $16
       where id = $17 and owner_id = $18`,
      [...shirtValues(kit.id, shirt), id, viewer.id],
    );
    if (before.kit_id !== kit.id) {
      await dropUnusedKit(db, before.kit_id, viewer.id);
    }
    await attachPhotos(db, id, viewer.id, shirt.photos);
    const { rows } = await db.query<{ id: string }>(
      "delete from photos where shirt_id = $1 and not (id = any($2::uuid[])) returning id",
      [id, shirt.photos.map((photo) => photo.id)],
    );
    return { removed: rows, kit: { slug: kit.slug, kept: kit.kept } };
  });
  if (saved === null) {
    return fail("not_found");
  }
  await Promise.all([
    deletePhotos(saved.removed.map((photo) => ({ ownerId: viewer.id, id: photo.id }))),
    forgetCachedPhotos(shirtTag(id)),
  ]);
  revalidatePath("/", "layout");
  return ok({ id, kit: saved.kit });
}

export async function deleteShirt(id: string): Promise<Result> {
  const viewer = await getViewer();
  if (viewer === null) {
    return fail("signed_out");
  }
  if (!z.uuid().safeParse(id).success) {
    return fail("invalid");
  }
  const photos = await transaction(async (db) => {
    const { rows } = await db.query<{ id: string }>(
      "select ph.id from photos ph join shirts s on s.id = ph.shirt_id where s.id = $1 and s.owner_id = $2",
      [id, viewer.id],
    );
    const deleted = await db.query<{ kit_id: number }>(
      "delete from shirts where id = $1 and owner_id = $2 returning kit_id",
      [id, viewer.id],
    );
    const [shirt] = deleted.rows;
    if (shirt === undefined) {
      return null;
    }
    await dropUnusedKit(db, shirt.kit_id, viewer.id);
    return rows;
  });
  if (photos === null) {
    return fail("not_found");
  }
  await Promise.all([
    deletePhotos(photos.map((photo) => ({ ownerId: viewer.id, id: photo.id }))),
    forgetCachedPhotos(shirtTag(id)),
  ]);
  revalidatePath("/", "layout");
  return done;
}

/** For the club picker. Members only, so the catalogue cannot be copied one query at a time. */
export async function findClubs(text: string): Promise<Array<Club>> {
  const viewer = await getViewer();
  return viewer === null ? [] : searchClubs(text.slice(0, 80));
}
