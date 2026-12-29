export const KIT_KINDS = ["home", "away", "third", "goalkeeper", "special"] as const;
export type KitKind = (typeof KIT_KINDS)[number];

export const CONDITIONS = ["new", "excellent", "good", "fair", "poor"] as const;
export type Condition = (typeof CONDITIONS)[number];

export const VERSIONS = ["replica", "player", "match_worn", "reissue"] as const;
export type Version = (typeof VERSIONS)[number];

export const SHIRT_STATES = ["owned", "wishlist"] as const;
export type ShirtState = (typeof SHIRT_STATES)[number];

export const VISIBILITIES = ["public", "private"] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export const PHOTO_KINDS = ["front", "back", "label", "detail"] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

export const REPORT_REASONS = ["wrong_data", "offensive", "not_theirs", "other"] as const;
export const REPORT_TARGETS = ["shirt", "profile", "list", "kit"] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

export const PATTERNS = [
  "solid",
  "stripes",
  "pinstripes",
  "hoops",
  "halves",
  "quarters",
  "sash",
  "band",
  "checks",
  "sleeves",
] as const;
export type Pattern = (typeof PATTERNS)[number];

/** Shirt colours by name, as the model answers them, with the value they are drawn in. */
export const COLORS = {
  white: "#f7f7f4",
  black: "#1b1b1d",
  grey: "#9b9ea3",
  red: "#cf2030",
  maroon: "#7a1f33",
  orange: "#ee7b1d",
  yellow: "#f7d117",
  gold: "#c79b3b",
  green: "#17894a",
  darkgreen: "#0e4b34",
  skyblue: "#7cc0ea",
  blue: "#1d4fae",
  navy: "#17233f",
  purple: "#5b3a91",
  pink: "#f0a3bd",
  brown: "#6b4530",
} as const;
export type Color = keyof typeof COLORS;
export const COLOR_NAMES = Object.keys(COLORS).filter((name): name is Color => name in COLORS);

export function toColors(names: ReadonlyArray<string>): Array<Color> {
  return names.filter((name): name is Color => name in COLORS);
}

export function toPattern(name: string): Pattern {
  return PATTERNS.find((pattern) => pattern === name) ?? "solid";
}

/** "1998-99" for a league season, "2004" for a shirt of one calendar year, as national teams have. */
export function seasonLabel(start: number, end: number): string {
  return end === start ? String(start) : `${start}-${String(end % 100).padStart(2, "0")}`;
}

export const decadeOf = (year: number) => Math.floor(year / 10) * 10;
