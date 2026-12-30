/** What a shirt looks like, written down. One JSON file per shirt in studio/specs; everything else is drawn from it. */
import { z } from "zod";

export const CUTS = ["crew", "v", "polo", "laces", "grandad", "long"] as const;
export type Cut = (typeof CUTS)[number];
/** Cuts that have a photograph with open sleeves too. In 3D the sleeves have no gathers, so one is enough. */
export const OPEN_CUTS: ReadonlyArray<Cut> = ["crew", "v", "polo"];

const color = z.string().regex(/^#[0-9a-f]{6}$/, "a colour such as #1d3a9b");
/** A file of studio/library without its extension: crests/ajax-1990. */
const piece = z.string().regex(/^(?:crests|makers|patterns|sponsors)\/[\da-z-]+$/);
const opacity = z.number().min(0).max(1).optional();
/** Numbers and the letters of an SVG path, so that nothing else can enter the drawing. */
const path = z.string().regex(/^[\d\sACHLMQSVZachlmqsvz.,-]+$/);

/**
 * Distances are in units of the artwork: the body goes from x = 210 to 776, its middle is 490, the shoulders are at
 * y = 80 and the hem is at 780. The left sleeve goes on to the left of the body and the right sleeve to its right.
 */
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
  /** Any other shape, such as a sash. */
  z.strictObject({ type: z.literal("shape"), color, path }),
  /** Any other line, such as a piping along a seam. */
  z.strictObject({ type: z.literal("line"), color, width: z.number().positive(), path }),
]);

export type Layer =
  | z.infer<typeof drawn>
  /** Layers that only show on part of the shirt. `mirrored` turns the whole group over, to the wearer's left. */
  | { type: "group"; clip: "half" | "yoke" | { x: number; width: number }; mirrored?: boolean; layers: Array<Layer> };

const layer: z.ZodType<Layer> = z.lazy(() =>
  z.union([
    drawn,
    z.strictObject({
      type: z.literal("group"),
      clip: z.union([z.enum(["half", "yoke"]), z.strictObject({ x: z.number(), width: z.number().positive() })]),
      mirrored: z.boolean().optional(),
      layers: z.array(layer).min(1),
    }),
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

export const specSchema = z.strictObject({
  id: z.string().regex(/^[\da-z]+(?:-[\da-z]+)*$/),
  team: z.string().min(1),
  season: z.string().regex(/^\d{4}(?:-\d{2})?$/),
  kind: z.enum(["home", "away", "third"]),
  /** Only a person who has looked at both pictures moves it to approved. */
  status: z.enum(["draft", "approved"]),
  cut: z.enum(CUTS),
  /** How the sleeves end: gathered in a ribbed band unless it says that they are open, with a flat hem. */
  sleeveEnds: z.literal("open").optional(),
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
    placket: color.optional(),
    laces: color.optional(),
  }),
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
    if (one.type === "group") {
      walk(one.layers, visit);
    }
  }
}

export function piecesOf(spec: Spec): Array<string> {
  const names = [...spec.pieces, ...(spec.sleevePieces ?? [])].map((one) => one.piece);
  walk([...spec.body, ...spec.sleeves], (one) => {
    if (one.type === "pattern" || one.type === "shoulder-repeat") {
      names.push(one.piece);
    }
  });
  return [...new Set(names)].toSorted();
}
