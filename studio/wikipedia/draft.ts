/** Writes a first spec of a shirt from what Wikipedia says about it. What it does not say goes to the differences. */
import { COLOR_NAMES, COLORS } from "../../src/lib/domain.ts";
import type { Color as ColorName } from "../../src/lib/domain.ts";
import type { Cut, Placed, Spec } from "../spec.ts";
import { colorsUnder } from "./drawing.ts";
import type { Reading } from "./drawing.ts";
import type { Neck } from "./neck.ts";
import type { Color } from "./pixels.ts";
import { cloth, contrast, luminance, toHex } from "./pixels.ts";

/** The first note of a draft. Whoever corrects one by hand takes it away, and then it is never written again. */
export const UNTOUCHED = "Written from Wikipedia's kit drawing, without a photo of the shirt.";

export interface Facts {
  id: string;
  team: string;
  season: string;
  /** The year the season starts. */
  year: number;
  maker: string;
  sponsor: string | null;
  /** Someone made sure of the sponsor, or that there was none. */
  sponsorChecked: boolean;
  sources: Array<string>;
}

/** A logo of the library: how wide it is for its height, and whether it can be painted in one colour. */
export interface Logo {
  piece: string;
  ratio: number;
  plain: boolean;
  /** The colour it had, when it is known. */
  color?: string;
  /** How tall it can be, when the usual is too little. */
  height?: number;
  /** Why it may not be the one of that year. */
  note?: string;
}

export interface Logos {
  maker: Logo | null;
  sponsor: Logo | null;
  crest: Logo | null;
}

const CUT_OF: Record<Neck["shape"], Cut> = { round: "crew", v: "v", folded: "polo" };

const WHITE: Color = [251, 251, 251];
const BLACK: Color = [23, 23, 23];

/** The colour for the logos: a light one of the shirt or white on dark cloth, and a dark one or black on light cloth. */
export function readable(
  under: ReadonlyArray<Color>,
  own: ReadonlyArray<Color>,
): { color: string; outline: string | null } {
  const worst = (color: Color): number => Math.min(...under.map((one) => contrast(one, color)));
  const best = (some: ReadonlyArray<Color>, least: number): Color | undefined =>
    some.filter((color) => worst(color) >= least).toSorted((a, b) => worst(b) - worst(a))[0];
  const light =
    best(
      own.filter((color) => luminance(color) > 0.35),
      3,
    ) ?? best([WHITE], 2.4);
  const found = light ?? best(own, 3.5) ?? best([BLACK], 3);
  if (found) {
    return { color: cloth(found), outline: null };
  }
  // On stripes of black and white nothing can be read without an edge.
  return { color: toHex(WHITE), outline: toHex(BLACK) };
}

/** The colour with a name that is nearest. */
function named([r, g, b]: Color): ColorName {
  const distance = (name: ColorName): number => {
    const value = Number.parseInt(COLORS[name].slice(1), 16);
    return Math.hypot(r - (value >> 16), g - ((value >> 8) & 255), b - (value & 255));
  };
  return COLOR_NAMES.toSorted((one, other) => distance(one) - distance(other))[0] ?? "white";
}

/** The largest size that fits in a box and keeps the proportions. */
const fit = (ratio: number, width: number, height: number): number =>
  Math.round(Math.min(width, height * ratio) * 10) / 10;

export function draft(facts: Facts, reading: Reading, neck: Neck, logos: Logos): Spec {
  const [main = WHITE] = reading.colors;
  const collar = cloth(neck.main);
  const trim = neck.trim === null ? null : cloth(neck.trim);
  const differences = [...reading.problems];
  const pieces: Array<Placed> = [];
  const place = (logo: Logo, x: number, y: number, most: number, tallest: number): void => {
    const width = fit(logo.ratio, most, logo.height ?? tallest);
    const under = colorsUnder(reading, { x, y, width, height: width / logo.ratio });
    const ink =
      logo.color === undefined ? readable(under, [...reading.colors, neck.main]) : { color: logo.color, outline: null };
    pieces.push({
      piece: logo.piece,
      x,
      y,
      width,
      ...(logo.plain ? { color: ink.color } : null),
      ...(logo.plain && ink.outline !== null ? { outline: { color: ink.outline, width: 5 } } : null),
    });
    if (logo.note !== undefined) {
      differences.push(logo.note);
    }
  };
  if (logos.maker) {
    place(logos.maker, 366, 258, 84, 52);
  } else {
    differences.push(`The logo of ${facts.maker} is missing.`);
  }
  if (logos.crest) {
    place(logos.crest, 622, 262, 84, 92);
  } else {
    differences.push("The crest is missing.");
  }
  if (logos.sponsor) {
    place(logos.sponsor, 493, 420, 330, 105);
  } else if (facts.sponsor !== null) {
    differences.push(`The logo of the sponsor, ${facts.sponsor}, is missing.`);
  }
  if (facts.sponsor === null && !facts.sponsorChecked) {
    differences.push("Wikipedia names no sponsor for that season: check whether it had one.");
  }
  differences.push("The colours and the pattern in `catalogue` are a guess: check them.");
  const cut = CUT_OF[neck.shape];
  return {
    id: facts.id,
    team: facts.team,
    season: facts.season,
    kind: "home",
    catalogue: {
      maker: facts.maker,
      sponsor: facts.sponsor,
      colors: [...new Set(reading.colors.map(named))].slice(0, 3),
      pattern: "solid",
    },
    status: "draft",
    cut,
    body: reading.body,
    sleeves: reading.sleeves,
    collar: {
      color: collar,
      ...(trim === null || trim === collar
        ? null
        : { trims: [{ from: neck.trimAt[0], to: neck.trimAt[1], color: trim }] }),
    },
    inside: cloth(main),
    ...(reading.cuffs === null ? null : { cuffs: reading.cuffs }),
    pieces,
    sources: facts.sources,
    differences,
    notes: [UNTOUCHED],
  };
}
