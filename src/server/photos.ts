import "server-only";
import { dangerouslyDeleteByTag } from "@vercel/functions";
import sharp from "sharp";
import type { PhotoKind } from "@/lib/domain";
import { query, queryOne, transaction } from "./db";
import { deletePhotos, putPhoto } from "./storage";

export type Size = { width: number; height: number };
export type StoredPhoto = Size & { id: string };

const FULL = 1600;
const CARD = 640;
/** Photos that wait for a shirt. Enough for a few shirts with every angle, not for using this as a hard disk. */
const MAX_WAITING = 40;
/** All the photos of one person: some 500 shirts with four each. */
const MAX_PHOTOS = 2000;

export const toCard = (image: Buffer) =>
  sharp(image).resize(CARD, CARD, { fit: "inside" }).webp({ quality: 80 }).toBuffer();

/** Counts the photo before its files are stored, so that uploads at the same time cannot go over a limit. */
async function reserve(photo: StoredPhoto, ownerId: string, kind: PhotoKind): Promise<boolean> {
  return transaction(async (db) => {
    await db.query("select pg_advisory_xact_lock(hashtext('photo:' || $1))", [ownerId]);
    const { rowCount } = await db.query(
      `insert into photos (id, owner_id, kind, width, height) select $1, $2, $3, $4, $5
       where (select count(*) from photos where owner_id = $2 and shirt_id is null) < $6
         and (select count(*) from photos where owner_id = $2) < $7`,
      [photo.id, ownerId, kind, photo.width, photo.height, MAX_WAITING, MAX_PHOTOS],
    );
    return rowCount === 1;
  });
}

/**
 * Saves a photo, not yet attached to a shirt, in every size. Null when the person has too many. Throws when the
 * bytes are not an image.
 */
export async function storePhoto(ownerId: string, bytes: Uint8Array, kind: PhotoKind): Promise<StoredPhoto | null> {
  // Rewriting the image also drops its metadata, which can hold the place where it was taken.
  const full = await sharp(bytes, { limitInputPixels: 50_000_000 })
    .rotate()
    .resize(FULL, FULL, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });

  const card = await toCard(full.data);
  const photo = { id: crypto.randomUUID(), width: full.info.width, height: full.info.height };
  if (!(await reserve(photo, ownerId, kind))) {
    return null;
  }
  try {
    await Promise.all([putPhoto(ownerId, photo.id, "full", full.data), putPhoto(ownerId, photo.id, "card", card)]);
  } catch (error) {
    await query("delete from photos where id = $1", [photo.id]);
    throw error;
  }
  return photo;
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
