import "server-only";
import { dangerouslyDeleteByTag } from "@vercel/functions";
import sharp from "sharp";
import type { PhotoKind } from "@/lib/domain";
import { cutOut } from "./cutout";
import { query, queryOne } from "./db";
import { deletePhotos, putPhoto } from "./storage";

export type StoredPhoto = {
  id: string;
  width: number;
  height: number;
  cutout: { width: number; height: number } | null;
};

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
  const cutout = kind === "front" || kind === "back" ? await tryCutOut(full.data) : null;

  const id = crypto.randomUUID();
  await Promise.all([
    putPhoto(ownerId, id, "full", full.data),
    putPhoto(ownerId, id, "card", await card(full.data)),
    ...(cutout === null
      ? []
      : [
          putPhoto(ownerId, id, "cutout", cutout.image),
          putPhoto(ownerId, id, "cutout-card", await card(cutout.image)),
        ]),
  ]);
  await query(
    `insert into photos (id, owner_id, kind, width, height, cutout_width, cutout_height, use_cutout)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [id, ownerId, kind, full.info.width, full.info.height, cutout?.width, cutout?.height, cutout !== null],
  );
  return {
    id,
    width: full.info.width,
    height: full.info.height,
    cutout: cutout === null ? null : { width: cutout.width, height: cutout.height },
  };
}

/** A shirt without a cutout is still worth saving. */
async function tryCutOut(full: Buffer) {
  try {
    const smaller = await sharp(full).resize(CUTOUT, CUTOUT, { fit: "inside", withoutEnlargement: true }).toBuffer();
    return await cutOut(smaller);
  } catch (error) {
    console.error("Cutout failed", error);
    return null;
  }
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
