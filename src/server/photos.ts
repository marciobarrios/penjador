import "server-only";
import { dangerouslyDeleteByTag } from "@vercel/functions";
import sharp from "sharp";
import type { PhotoKind } from "@/lib/domain";
import { cutOut } from "./cutout";
import { query, queryOne } from "./db";
import { deletePhotos, getPhoto, putPhoto } from "./storage";

export type Size = { width: number; height: number };
export type StoredPhoto = Size & { id: string };

const FULL = 1600;
const CUTOUT = 1200;
const CARD = 640;

const card = (image: Buffer) => sharp(image).resize(CARD, CARD, { fit: "inside" }).webp({ quality: 80 }).toBuffer();

/** Saves a photo, not yet attached to a shirt, in every size. Throws when the bytes are not an image. */
export async function storePhoto(ownerId: string, bytes: Uint8Array, kind: PhotoKind): Promise<StoredPhoto> {
  // Rewriting the image also drops its metadata, which can hold the place where it was taken.
  const full = await sharp(bytes, { limitInputPixels: 50_000_000 })
    .rotate()
    .resize(FULL, FULL, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });

  const id = crypto.randomUUID();
  await Promise.all([putPhoto(ownerId, id, "full", full.data), putPhoto(ownerId, id, "card", await card(full.data))]);
  await query("insert into photos (id, owner_id, kind, width, height) values ($1, $2, $3, $4, $5)", [
    id,
    ownerId,
    kind,
    full.info.width,
    full.info.height,
  ]);
  return { id, width: full.info.width, height: full.info.height };
}

/**
 * Cuts the shirt out of a photo stored a moment ago. It takes seconds, so it is apart from the upload, and the shirt
 * may already be saved when it ends: then the cutout replaces the photo there. Null when it does not come out well.
 */
export async function addCutout(ownerId: string, id: string): Promise<Size | null> {
  const stored = await getPhoto(ownerId, id, "full");
  if (stored === null) {
    return null;
  }
  const smaller = await sharp(await stored.arrayBuffer())
    .resize(CUTOUT, CUTOUT, { fit: "inside", withoutEnlargement: true })
    .toBuffer();
  const cutout = await cutOut(smaller);
  if (cutout === null) {
    return null;
  }
  const { image, width, height } = cutout;
  await Promise.all([putPhoto(ownerId, id, "cutout", image), putPhoto(ownerId, id, "cutout-card", await card(image))]);
  const updated = await queryOne(
    `update photos set cutout_width = $3, cutout_height = $4, use_cutout = true where id = $1 and owner_id = $2
     returning id`,
    [id, ownerId, width, height],
  );
  if (updated === null) {
    // Deleted in the meantime.
    await deletePhotos([{ ownerId, id }]);
    return null;
  }
  return { width, height };
}

/** Deletes photos that were uploaded but never saved with a shirt. */
export async function deleteForgottenPhotos(ownerId: string): Promise<void> {
  const forgotten = await query<{ id: string }>(
    `delete from photos where owner_id = $1 and shirt_id is null and created_at < now() - interval '1 day' returning id`,
    [ownerId],
  );
  await deletePhotos(forgotten.map(({ id }) => ({ ownerId, id })));
}

export async function photoForViewer(id: string) {
  return queryOne<{ owner_id: string; shirt_id: string | null; is_public: boolean; has_cutout: boolean }>(
    `select ph.owner_id, ph.shirt_id, ph.cutout_width is not null as has_cutout,
       coalesce(s.visibility = 'public' and p.visibility = 'public' and p.suspended_at is null, false) as is_public
     from photos ph
     join profiles p on p.user_id = ph.owner_id
     left join shirts s on s.id = ph.shirt_id
     where ph.id = $1`,
    [id],
  );
}

/** Public photos stay in Vercel's cache. When they stop being public, or are deleted, they must leave it at once. */
export const ownerTag = (ownerId: string) => `owner-${ownerId}`;
export const shirtTag = (shirtId: string) => `shirt-${shirtId}`;

export async function forgetCachedPhotos(tag: string): Promise<void> {
  if (process.env.VERCEL === "1") {
    await dangerouslyDeleteByTag(tag);
  }
}
