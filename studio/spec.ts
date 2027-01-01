/** What a shirt looks like, written down. One JSON file per shirt in studio/specs; everything else is drawn from it. */
import { z } from "zod";
import { COLOR_NAMES, PATTERNS } from "../src/lib/domain.ts";
import { TECHNIQUES } from "./settings.ts";
import type { Technique } from "./settings.ts";

/** `mock` is a round neck whose collar is high and stands up. */
export const CUTS = ["crew", "v", "polo", "grandad", "long", "mock"] as const;
export type Cut = (typeof CUTS)[number];

const color = z.string().regex(/^#[0-9a-f]{6}$/, "a colour such as #1d3a9b");
/** A file of studio/library without its extension: crests/ajax-1990. */
const area = z.tuple([z.number(), z.number(), z.number().positive(), z.number().positive()]);
const piece = z.string().regex(/^(?:crests|makers|patterns|sponsors)\/[\da-z-]+$/);
const opacity = z.number().min(0).max(1).optional();
/** Numbers and the letters of an SVG path, so that nothing else can enter the drawing. */
const path = z.string().regex(/^[\d\sACHLMQSVZachlmqsvz.,-]+$/);

/**
 * Distances are in units of the artwork: the body goes from x = 210 to 776, its middle is 490, the shoulders are at
 * y = 80 and the hem is at 780. The left sleeve goes on to the left of the body and the right sleeve to its right.
 */
/** Any other shape, such as a sash. */
const shape = z.strictObject({ type: z.literal("shape"), color, path });
/** Any other line, such as a piping along a seam. */
const line = z.strictObject({ type: z.literal("line"), color, width: z.number().positive(), path });

const drawn = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("fill"), color }),
  /** Stripes (vertical) or hoops (horizontal), each as where it starts and how wide it is. */
  z.strictObject({
    type: z.literal("bars"),
    direction: z.enum(["vertical", "horizontal"]),
    color,
    bars: z.array(z.tuple([z.number(), z.number().positive()])).min(1),
  }),
  /** Thin lines all over: straight down, or following the shoulder and the sleeve. */
  z.strictObject({
    type: z.literal("pinstripes"),
    direction: z.enum(["vertical", "sleeve"]),
    color,
    start: z.number(),
    every: z.number().positive(),
    width: z.number().positive(),
    opacity,
  }),
  /** Lines along the top of the shoulders and sleeves, `at` being how far below the edge their middle is. */
  z.strictObject({
    type: z.literal("shoulder-lines"),
    color,
    at: z.array(z.number()).min(1),
    width: z.number().positive(),
  }),
  /** A small piece repeated along the shoulders and sleeves. `starts`: the first one on the shoulder and on the sleeve. */
  z.strictObject({
    type: z.literal("shoulder-repeat"),
    piece,
    color,
    at: z.number(),
    width: z.number().positive(),
    every: z.number().positive(),
    starts: z.tuple([z.number(), z.number()]),
  }),
  /** Lines parallel to the end of the sleeve, `at` being how far from it. */
  z.strictObject({
    type: z.literal("cuff-lines"),
    color,
    at: z.array(z.number()).min(1),
    width: z.number().positive(),
    opacity,
    dash: z.tuple([z.number(), z.number()]).optional(),
    /** Where in the dashes the lines start. */
    dashOffset: z.number().optional(),
  }),
  /** The slanted seam of raglan sleeves. */
  z.strictObject({ type: z.literal("raglan-seam"), color, width: z.number().positive() }),
  /** A drawing of the library that fills the cloth. */
  z.strictObject({
    type: z.literal("pattern"),
    piece,
    color: color.optional(),
    opacity,
    /** Which point of the pattern goes where, and how it is turned. */
    moved: z
      .strictObject({
        from: z.tuple([z.number(), z.number()]),
        to: z.tuple([z.number(), z.number()]),
        rotate: z.number(),
      })
      .optional(),
  }),
  shape,
  line,
]);

export type Layer =
  | z.infer<typeof drawn>
  /** Layers that only show on part of the shirt. `mirrored` turns the whole group over, to the wearer's left. */
  | { type: "group"; clip: "half" | "yoke" | { x: number; width: number }; mirrored?: boolean; layers: Array<Layer> }
  /**
   * Layers of one of the two pictures. The photographed shirts are longer, and their templates make what is below
   * y = 480 taller (a third more in the V-neck, a fifth in the round neck). Slanted lines and hoops show it.
   */
  | { type: "only"; picture: Technique; layers: Array<Layer> };

const layer: z.ZodType<Layer> = z.lazy(() =>
  z.union([
    drawn,
    z.strictObject({
      type: z.literal("group"),
      clip: z.union([z.enum(["half", "yoke"]), z.strictObject({ x: z.number(), width: z.number().positive() })]),
      mirrored: z.boolean().optional(),
      layers: z.array(layer).min(1),
    }),
    z.strictObject({ type: z.literal("only"), picture: z.enum(TECHNIQUES), layers: z.array(layer).min(1) }),
  ]),
);

const placed = z.strictObject({
  piece,
  /** Its middle. */
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  /** Only to stretch it; otherwise it keeps its proportions. */
  height: z.number().positive().optional(),
  rotate: z.number().optional(),
  /** Paints all of it in one colour. Logos have it; crests keep their own colours. */
  color: color.optional(),
  outline: z.strictObject({ color, width: z.number().positive() }).optional(),
});
export type Placed = z.infer<typeof placed>;

/** The parts around the neck. The stand is the back of the collar, seen through the neck. */
export const NECK_PARTS = ["inside", "stand", "collar", "placket", "body"] as const;
export type NeckPart = (typeof NECK_PARTS)[number];
/**
 * What the neck has on it, such as a tape, a button or an edge of another colour. These parts are not on the artwork,
 * so distances are in thousandths of the width of the finished picture, and each of the two pictures needs its own.
 */
const onNeck = z.strictObject({
  /** It only shows on these parts. */
  on: z.array(z.enum(NECK_PARTS)).min(1),
  layers: z.array(z.discriminatedUnion("type", [shape, line])).optional(),
  pieces: z.array(placed).optional(),
});
export type OnNeck = z.infer<typeof onNeck>;

export const specSchema = z.strictObject({
  id: z.string().regex(/^[\da-z]+(?:-[\da-z]+)*$/),
  team: z.string().min(1),
  season: z.string().regex(/^\d{4}(?:-\d{2})?$/),
  kind: z.enum(["home", "away", "third"]),
  /** What its entry of the catalogue says. No maker or sponsor: it had none, or nobody knows. */
  catalogue: z.strictObject({
    maker: z.string().min(1).nullable(),
    sponsor: z.string().min(1).nullable(),
    /** The main one first. */
    colors: z.array(z.enum(COLOR_NAMES)).min(1).max(3),
    pattern: z.enum(PATTERNS),
  }),
  /** Only a person who has looked at both pictures moves it to approved. */
  status: z.enum(["draft", "approved"]),
  cut: z.enum(CUTS),
  /**
   * The short sleeves of the 3D picture end open. Every new shirt has it. The ones drawn before 2027 do not, because
   * their pictures were already reviewed with the first templates, whose sleeves close a little at the end.
   */
  looseSleeves: z.literal(true).optional(),
  body: z.array(layer).min(1),
  sleeves: z.array(layer).min(1),
  collar: z.strictObject({
    color,
    /** Trims, as shares of its height: 0 is the seam (or the fold of a polo collar) and 1 the free edge. */
    trims: z
      .array(
        z.strictObject({
          from: z.number(),
          to: z.number(),
          color,
          /** A second colour, in small checks with the first. */
          checks: color.optional(),
        }),
      )
      .optional(),
    /** The colour of the half at the right of the picture, when the two halves differ. */
    otherHalf: color.optional(),
    /**
     * The back of the collar, seen through the neck, when it is not like the front. Its trims go from 0, where the
     * inside of the shirt starts, to 1 at the top.
     */
    stand: z
      .strictObject({
        color,
        trims: z.array(z.strictObject({ from: z.number(), to: z.number(), color })).optional(),
      })
      .optional(),
    placket: color.optional(),
    /** The neck is buttoned up. Only for polos: takes the folds of the open neck away, and `neck` draws the rest. */
    buttoned: z.literal(true).optional(),
    laces: color.optional(),
  }),
  /** Drawn over the neck of each picture, in this order. */
  neck: z.strictObject({ photo: z.array(onNeck), "3d": z.array(onNeck) }).optional(),
  /**
   * Where the seams of the neck of the template do not belong, such as the tip of a V under a collar that is cut
   * straight: `[x, y, width, height]`, measured like `neck`. The light there goes evenly from one side to the other.
   */
  smoothed: z.strictObject({ photo: z.array(area), "3d": z.array(area) }).optional(),
  /**
   * The 3D templates with a V neck repeat a sliver of the cloth down the middle, under the collar. It only shows when
   * a small mark falls on it: this joins the two halves.
   */
  joined: z.literal(true).optional(),
  /** The inside of the back, seen through the neck. */
  inside: color,
  /** Without it, the artwork of the sleeve goes on to the end. */
  cuffs: color.optional(),
  /** Crest, maker and sponsor. */
  pieces: z.array(placed),
  sleevePieces: z.array(placed).optional(),
  /** Pages where the details were looked up. Their pictures are never stored in the repository. */
  sources: z.array(z.url()),
  /** What is known to be wrong. A shirt is not taken to anyone to approve while there is something here. */
  differences: z.array(z.string()),
  /** What is worth knowing and is no mistake: which photos there are, or what they do not let see. */
  notes: z.array(z.string()),
});
export type Spec = z.infer<typeof specSchema>;

export function walk(layers: ReadonlyArray<Layer>, visit: (one: Layer) => void): void {
  for (const one of layers) {
    visit(one);
    if (one.type === "group" || one.type === "only") {
      walk(one.layers, visit);
    }
  }
}

export function piecesOf(spec: Spec): Array<string> {
  const onNeck = [...(spec.neck?.photo ?? []), ...(spec.neck?.["3d"] ?? [])].flatMap(({ pieces }) => pieces ?? []);
  const names = [...spec.pieces, ...(spec.sleevePieces ?? []), ...onNeck].map((one) => one.piece);
  walk([...spec.body, ...spec.sleeves], (one) => {
    if (one.type === "pattern" || one.type === "shoulder-repeat") {
      names.push(one.piece);
    }
  });
  return [...new Set(names)].toSorted();
}
