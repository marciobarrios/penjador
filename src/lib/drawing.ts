/** The pictures of the shirt studio, as the admin and the studio's command line both see them. */
export const DRAWING_STATUSES = ["pending", "changes", "approved"] as const;
export type DrawingStatus = (typeof DRAWING_STATUSES)[number];

/** What the list can be reduced to: "automatic" are the approved ones that no person decided on. */
export const DRAWING_FILTERS = ["all", ...DRAWING_STATUSES, "automatic"] as const;
export type DrawingFilter = (typeof DRAWING_FILTERS)[number];

export const DRAWING_TECHNIQUES = ["photo", "3d"] as const;
export type DrawingTechnique = (typeof DRAWING_TECHNIQUES)[number];
/** The one the app shows. This is the only place to change it. */
export const DEFAULT_TECHNIQUE: DrawingTechnique = "photo";

/** What was decided about an entry nobody has drawn: nothing yet, to draw it in the next batch, or not to. */
export const DRAWING_REQUESTS = ["open", "next", "never"] as const;
export type DrawingRequest = (typeof DRAWING_REQUESTS)[number];

/** A photo of the real shirt. `name` is made of its bytes, and `page` is where it was found. */
export type DrawingPhoto = { name: string; extension: "jpg" | "png" | "webp"; page?: string; label?: string };

/** Paths in the bucket, after `drawings/`, and in the address, after `/api/drawings/`. */
export const pictureFile = (id: string, version: string, technique: DrawingTechnique, isSmall = false): string =>
  `${id}/${version}/${technique}${isSmall ? "-card" : ""}.webp`;
export const photoFile = (id: string, { name, extension }: DrawingPhoto, isSmall = false): string =>
  `${id}/real/${isSmall ? `${name}-card.webp` : `${name}.${extension}`}`;

const PICTURE = /^[\da-f]{16}\/(?:photo|3d)(?:-card)?\.webp$/;
const PHOTO = /^real\/[\da-f]{16}(?:-card\.webp|\.(?:jpg|png|webp))$/;

/** The seasons a shirt was worn, by the year each one starts: "1991-93" is two seasons, and "1970" is one. */
export function yearsOf(season: string): { first: number; last: number } {
  const [start = "", end] = season.split("-");
  const first = Number(start);
  if (end === undefined) {
    return { first, last: first };
  }
  const century = first - (first % 100);
  const until = century + Number(end);
  return { first, last: Math.max((until < first ? until + 100 : until) - 1, first) };
}

/** Whether a path is one that the functions above could have made. */
export function isDrawingFile(path: string): boolean {
  const [, id, file] = /^([^/]*)\/(.*)$/.exec(path) ?? [];
  return (
    id !== undefined && file !== undefined && /^[\da-z-]{3,100}$/.test(id) && (PICTURE.test(file) || PHOTO.test(file))
  );
}

/** The picture of a catalogue entry that everybody may see. */
export type KitDrawing = { id: string; version: string };

/** What a picture is when everybody may ask for it: the technique the app shows, of some shirt and version. */
export function publicPicture(path: string): KitDrawing | null {
  const [id = "", version = ""] = path.split("/");
  const isShown = [true, false].some((isSmall) => pictureFile(id, version, DEFAULT_TECHNIQUE, isSmall) === path);
  return isShown && isDrawingFile(path) ? { id, version } : null;
}

/** What the public pictures of a shirt have in Vercel's cache, to take them out of it. */
export const drawingTag = (id: string): string => `drawing-${id}`;

export const drawingUrl = (path: string): string => `/api/drawings/${path}`;
