/** When a shirt can be approved without a person: what the independent reviews of its pictures have to say. */
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { hashOf, readSpec } from "./files.ts";
import { readReferences, referencePath } from "./references.ts";
import type { Spec } from "./spec.ts";

const reviewSchema = z.strictObject({
  /** Who looked. Two reviews by the same one count as one. */
  reviewer: z.string().min(1),
  model: z.string().min(1),
  date: z.iso.date(),
  /** What `studio version` said about the pictures that were looked at. */
  version: z.string().regex(/^[\da-f]{16}$/),
  /** What `studio version` said about the main photo they were compared with. */
  photo: z.string().regex(/^[\da-f]{16}$/),
  /** What it had to be a shirt of: the team, the season and the kind of the spec. */
  shirt: z.string().min(1),
  /** Every difference with the real shirt. None means that the review is clean. */
  found: z.array(z.string().min(1)),
  /** Whether the main photo is of the shirt of that very season and kind. */
  isRightShirt: z.boolean(),
  /** What matters and no photo shows, such as a crest that had to be guessed. */
  guessed: z.array(z.string().min(1)),
  /** Whether what a person asked for was done, or null when nobody asked for anything. */
  isRequestDone: z.boolean().nullable(),
});
export type Review = z.infer<typeof reviewSchema>;

/** Smaller ones hide what is wrong. */
export const LEAST_WIDTH = 600;
const NEEDED = 2;

const REVIEWS = path.join(import.meta.dir, "reviews");

/** The oldest one first. */
export async function readReviews(id: string): Promise<Array<Review>> {
  const file = Bun.file(path.join(REVIEWS, `${id}.json`));
  return (await file.exists()) ? z.array(reviewSchema).parse(await file.json()) : [];
}

/** What stops a shirt from being approved without a person. Nothing, when it can be. */
export function obstacles({
  spec,
  version,
  photo,
  shirt,
  reviews,
  width,
  comment,
}: {
  spec: Pick<Spec, "differences">;
  version: string;
  /** Names the main photo, or null when there is none. */
  photo: string | null;
  shirt: string;
  reviews: ReadonlyArray<Review>;
  /** Of the main photo, or null when there is none. */
  width: number | null;
  /** What a person asked to change, or nothing. */
  comment: string;
}): Array<string> {
  const last = reviews.slice(-NEEDED);
  const isReviewed =
    last.length === NEEDED &&
    last.every((review) => review.version === version && review.photo === photo && review.shirt === shirt) &&
    new Set(last.map(({ reviewer }) => reviewer)).size === NEEDED;
  return [
    ...(spec.differences.length > 0 ? ["it has differences to correct"] : []),
    ...(width === null || width < LEAST_WIDTH ? [`the main photo is less than ${LEAST_WIDTH} pixels wide`] : []),
    ...(isReviewed
      ? []
      : [`its last ${NEEDED} reviews are not of these pictures, this photo and this shirt, by different reviewers`]),
    ...last.flatMap(({ found }) => found),
    ...last.flatMap(({ guessed }) => guessed.map((guess) => `guessed: ${guess}`)),
    ...(last.every(({ isRightShirt }) => isRightShirt) ? [] : ["the main photo is of another season or kind"]),
    ...(comment === "" || last.every(({ isRequestDone }) => isRequestDone === true)
      ? []
      : [`nobody confirmed that what was asked for is done: ${comment}`]),
  ];
}

export const shirtOf = ({ team, season, kind }: Pick<Spec, "team" | "season" | "kind">): string =>
  `${team} ${season} ${kind}`;

/** The main photo of a shirt, or null when this computer does not have it. */
export async function mainPhoto(id: string): Promise<{ name: string; width: number } | null> {
  const [main] = (await readReferences())[id] ?? [];
  if (main === undefined || !(await Bun.file(referencePath(main.file)).exists())) {
    return null;
  }
  const bytes = await Bun.file(referencePath(main.file)).bytes();
  return { name: hashOf(bytes), width: (await sharp(bytes).metadata()).autoOrient.width };
}

/** `webPhoto` is the main photo that a person sees on the web. */
export async function obstaclesOf(
  id: string,
  version: string,
  webPhoto: string | null,
  comment: string,
): Promise<Array<string>> {
  const [spec, main] = await Promise.all([readSpec(id), mainPhoto(id)]);
  if (main === null) {
    return ["the main photo is not on this computer: pull first"];
  }
  if (main.name !== webPhoto) {
    return ["the web has another main photo: push first"];
  }
  try {
    const reviews = await readReviews(id);
    return obstacles({ spec, version, photo: main.name, shirt: shirtOf(spec), reviews, width: main.width, comment });
  } catch (error) {
    // One file with a mistake should not stop the rest.
    return [`its reviews cannot be read: ${String(error)}`];
  }
}
