import "server-only";
import { deleteFile, getFile, putFile } from "./bucket";

/** Sizes each photo is kept in. The cutouts are missing when the background could not be removed well. */
export const VARIANTS = ["full", "card", "cutout", "cutout-card"] as const;
export type Variant = (typeof VARIANTS)[number];

const DELETES_AT_ONCE = 24;

const keyOf = (ownerId: string, photoId: string, variant: Variant) => `${ownerId}/${photoId}/${variant}.webp`;

export async function putPhoto(ownerId: string, photoId: string, variant: Variant, body: Buffer): Promise<void> {
  await putFile(keyOf(ownerId, photoId, variant), body, "image/webp");
}

export async function getPhoto(ownerId: string, photoId: string, variant: Variant): Promise<Response | null> {
  return getFile(keyOf(ownerId, photoId, variant));
}

export async function deletePhotos(photos: ReadonlyArray<{ ownerId: string; id: string }>): Promise<void> {
  const keys = photos.flatMap(({ ownerId, id }) => VARIANTS.map((variant) => keyOf(ownerId, id, variant)));
  for (let start = 0; start < keys.length; start += DELETES_AT_ONCE) {
    // oxlint-disable-next-line no-await-in-loop -- a whole collection at once would be thousands of requests
    await Promise.all(keys.slice(start, start + DELETES_AT_ONCE).map(deleteFile));
  }
}
