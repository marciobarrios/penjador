/** The two ways of making a picture. Every shirt always gets both. */
export const TECHNIQUES = ["photo", "3d"] as const;
export type Technique = (typeof TECHNIQUES)[number];

/** The one the app shows. This is the only place to change it. */
export const DEFAULT_TECHNIQUE: Technique = "photo";
