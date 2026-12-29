import "server-only";
import sharp from "sharp";
import { cutOut } from "./cutout";
import { queryOne } from "./db";
import { toCard } from "./photos";
import type { Size } from "./photos";
import { deletePhotos, getPhoto, putPhoto } from "./storage";

// Apart from photos.ts because it loads the models' runtime, which is only deployed with the cutout route.

const CUTOUT = 1200;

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
  await Promise.all([
    putPhoto(ownerId, id, "cutout", image),
    putPhoto(ownerId, id, "cutout-card", await toCard(image)),
  ]);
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
