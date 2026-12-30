/** The pictures of the shirt studio, as the admin and the studio's command line both see them. */
export const DRAWING_STATUSES = ["pending", "changes", "approved"] as const;
export type DrawingStatus = (typeof DRAWING_STATUSES)[number];

export const DRAWING_TECHNIQUES = ["photo", "3d"] as const;
export type DrawingTechnique = (typeof DRAWING_TECHNIQUES)[number];

/** A photo of the real shirt. `name` is made of its bytes, and `page` is where it was found. */
export type DrawingPhoto = { name: string; extension: "jpg" | "png" | "webp"; page?: string; label?: string };

/** Paths in the bucket, after `drawings/`, and in the address, after `/api/drawings/`. */
export const pictureFile = (id: string, version: string, technique: DrawingTechnique, isSmall = false): string =>
  `${id}/${version}/${technique}${isSmall ? "-card" : ""}.webp`;
export const photoFile = (id: string, { name, extension }: DrawingPhoto, isSmall = false): string =>
  `${id}/real/${isSmall ? `${name}-card.webp` : `${name}.${extension}`}`;

const PICTURE = /^[\da-f]{16}\/(?:photo|3d)(?:-card)?\.webp$/;
const PHOTO = /^real\/[\da-f]{16}(?:-card\.webp|\.(?:jpg|png|webp))$/;

/** Whether a path is one that the functions above could have made. */
export function isDrawingFile(path: string): boolean {
  const [, id, file] = /^([^/]*)\/(.*)$/.exec(path) ?? [];
  return (
    id !== undefined && file !== undefined && /^[\da-z-]{3,100}$/.test(id) && (PICTURE.test(file) || PHOTO.test(file))
  );
}

export const drawingUrl = (path: string): string => `/api/drawings/${path}`;
