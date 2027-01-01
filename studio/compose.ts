/** Puts the flat artwork on a template. Pure: pixels in, pixels out. */
import { CANVAS, SCALE } from "./artwork.ts";
import type { Technique } from "./settings.ts";
import type { NeckPart, Spec } from "./spec.ts";
import { PART, artworkX, artworkY, collarShare, light } from "./template.ts";
import type { Template } from "./template.ts";

/** Red, green and blue for each pixel. What goes on the neck also has how opaque it is. */
export interface Pixels {
  data: Uint8Array;
  width: number;
  height: number;
}

type Rgb = readonly [number, number, number];
export const rgb = (hex: string): Rgb => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

const EYELETS = "#203a4a";
/** The photographs are of white shirts, whose folds look too faint on a coloured one. */
const CONTRAST: Record<Technique, number> = { photo: 1.45, "3d": 1.1 };
/** Black cloth still shows some light. */
const SHEEN = 0.04;
/** The most that the middle of the chest repeats, in the units of `u`: beyond it the row belongs to the collar. */
const SLIVER = 100;
/** The part of a smoothed area, at its foot, that fades into the cloth. */
const FADE = 0.3;

/** The width of a check of the collar, for a picture 1000 wide. */
const CHECK = 5.5;

export interface Drawn {
  body: Pixels;
  sleeves: Pixels;
  /** Over the finished picture and of its size, in the order they are drawn. */
  neck?: ReadonlyArray<{ on: ReadonlyArray<NeckPart>; pixels: Pixels }>;
}

/** The column in the middle of the collar, where the two halves of the shirt meet. */
function middle({ width, part }: Template): number {
  let [from, to] = [width, 0];
  for (const [index, kind] of part.entries()) {
    if (kind === PART.collar) {
      from = Math.min(from, index % width);
      to = Math.max(to, index % width);
    }
  }
  return (from + to) / 2;
}

/** Columns beside the neck that still belong to the back of the collar, where its ends round off. */
const ROUND = 6;

/** For each column, the row where the back of the collar ends and the inside of the shirt starts, and its top row. */
function stand({ width, height, part }: Template): { from: Int32Array; top: Int32Array } {
  const from = new Int32Array(width).fill(-1);
  const top = new Int32Array(width).fill(-1);
  for (let x = 0; x < width; x++) {
    let start = -1;
    for (let y = 0; y < height; y++) {
      const kind = part[y * width + x];
      if (kind === PART.collar) {
        start = start === -1 ? y : start;
      } else if (start !== -1) {
        // Below a leaf there is the body instead.
        if (kind === PART.inside) {
          [from[x], top[x]] = [y, start];
        }
        break;
      }
    }
  }
  const known = [...from.keys()].filter((x) => from[x] !== -1);
  const [first, last] = [known[0] ?? 0, known.at(-1) ?? 0];
  for (let beyond = 1; known.length > 0 && beyond <= ROUND; beyond++) {
    [from[first - beyond], top[first - beyond]] = [from[first] ?? -1, top[first] ?? -1];
    [from[last + beyond], top[last + beyond]] = [from[last] ?? -1, top[last] ?? -1];
  }
  return { from, top };
}

/** On the outline of the shirt some pixels have no part of their own: the nearest one that has, or the same pixel. */
function nearest({ width, part }: Template, index: number): number {
  if (part[index] !== PART.none) {
    return index;
  }
  for (let away = 1; away <= 3; away++) {
    for (const step of [away * width, -away * width, away, -away]) {
      if ((part[index + step] ?? PART.none) !== PART.none) {
        return index + step;
      }
    }
  }
  return index;
}

const NECK: ReadonlyMap<number, NeckPart> = new Map([
  [PART.inside, "inside"],
  [PART.collar, "collar"],
  [PART.placket, "placket"],
  [PART.body, "body"],
]);

/** Reads the artwork between pixels. */
function sample(from: Pixels, x: number, y: number, into: Float32Array): void {
  const cx = Math.min(Math.max(x, 0), from.width - 1);
  const cy = Math.min(Math.max(y, 0), from.height - 1);
  const left = Math.min(Math.floor(cx), from.width - 2);
  const top = Math.min(Math.floor(cy), from.height - 2);
  const [fx, fy] = [cx - left, cy - top];
  const start = (top * from.width + left) * 3;
  const below = start + from.width * 3;
  for (let channel = 0; channel < 3; channel++) {
    const a = from.data[start + channel] ?? 0;
    const b = from.data[start + channel + 3] ?? 0;
    const c = from.data[below + channel] ?? 0;
    const d = from.data[below + channel + 3] ?? 0;
    into[channel] = (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
  }
}

/** The light of the template, without the seams inside the given areas. */
export function smooth(
  shade: Uint8Array,
  { width, height }: Pick<Template, "width" | "height">,
  areas: Array<[number, number, number, number]>,
): Uint8Array {
  if (areas.length === 0) {
    return shade;
  }
  // Not `slice`: on a Buffer it shares the memory, and the next shirts would be made with this light.
  const out = Uint8Array.from(shade);
  const scale = width / 1000;
  for (const area of areas) {
    const [left = 0, top = 0, wide = 1, tall = 1] = area.map((one) => Math.round(one * scale));
    const edge = (x: number, y: number): number => {
      let total = 0;
      for (let near = -2; near <= 2; near++) {
        total += shade[y * width + x + near] ?? 0;
      }
      return total / 5;
    };
    for (let y = Math.max(top, 0); y < Math.min(top + tall, height); y++) {
      const [from, to] = [edge(left, y), edge(left + wide, y)];
      // The last rows fade into the cloth below.
      const share = Math.min((top + tall - y) / (tall * FADE), 1);
      for (let x = left; x <= left + wide; x++) {
        const even = from + ((to - from) * (x - left)) / wide;
        const index = y * width + x;
        out[index] = Math.round(even * share + (shade[index] ?? 0) * (1 - share));
      }
    }
  }
  return out;
}

/** Where each pixel looks across the artwork, without the sliver that the middle of the chest repeats. */
export function join({ u, part, width, height }: Pick<Template, "u" | "part" | "width" | "height">): Uint16Array {
  const out = u.slice();
  const middle = Math.round(width / 2);
  const reach = Math.round(width * 0.03);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    const at = (x: number): number => u[row + x] ?? 0;
    for (let x = middle - 5; x < middle + 5; x++) {
      const cloth = part[row + x - 5] === PART.body && part[row + x + 6] === PART.body;
      if (!cloth || at(x + 1) >= at(x)) {
        continue;
      }
      const repeated = at(x) + (at(x) - at(x - 5)) / 5 - at(x + 1);
      if (repeated > SLIVER) {
        break;
      }
      // Each half gives way by half of it at the seam, and by less and less further out.
      for (let far = 0; far < reach; far++) {
        const give = Math.round((repeated / 2) * (1 - far / reach));
        for (const [index, move] of [
          [row + x - far, -give],
          [row + x + 1 + far, give],
        ] as const) {
          if (part[index] === PART.body) {
            out[index] = (u[index] ?? 0) + move;
          }
        }
      }
      break;
    }
  }
  return out;
}

/** The shirt cut out, as RGBA at the size of the template. */
export function compose(spec: Spec, artwork: Drawn, template: Template, technique: Technique): Uint8ClampedArray {
  const { width, height, v, part, alpha } = template;
  const u = spec.joined === true && technique === "3d" ? join(template) : template.u;
  const baked = spec.collar.buttoned === true ? template.closed : template.shade;
  if (baked === undefined) {
    throw new Error(`${spec.id}: the neck of this cut cannot be buttoned up`);
  }
  const shade = smooth(baked, template, spec.smoothed?.[technique] ?? []);
  const collar = rgb(spec.collar.color);
  const otherHalf = rgb(spec.collar.otherHalf ?? spec.collar.color);
  const half = spec.collar.otherHalf === undefined ? width : middle(template);
  const check = (CHECK * width) / 1000;
  const trims = (spec.collar.trims ?? []).map((trim) => ({
    from: trim.from,
    to: trim.to,
    colors: [rgb(trim.color), rgb(trim.checks ?? trim.color)] as const,
  }));
  const back = stand(template);
  const backColor = spec.collar.stand && {
    color: rgb(spec.collar.stand.color),
    trims: (spec.collar.stand.trims ?? []).map(({ from, to, color: own }) => ({ from, to, color: rgb(own) })),
  };
  const flat = new Map<number, Rgb>([
    [PART.inside, rgb(spec.inside)],
    [PART.laces, rgb(spec.collar.laces ?? spec.collar.color)],
    [PART.placket, rgb(spec.collar.placket ?? spec.collar.color)],
    [PART.eyelets, rgb(EYELETS)],
  ]);
  if (spec.cuffs !== undefined) {
    flat.set(PART.cuff, rgb(spec.cuffs));
  }
  const lights = Float32Array.from({ length: 256 }, (_, value) => light(value) ** CONTRAST[technique]);
  const out = new Uint8ClampedArray(width * height * 4);
  const color = new Float32Array(3);
  for (let index = 0; index < width * height; index++) {
    const cover = alpha[index] ?? 0;
    if (cover === 0) {
      continue;
    }
    const cloth = nearest(template, index);
    const kind = part[cloth] ?? PART.none;
    const [column, row] = [cloth % width, Math.floor(cloth / width)];
    const inside = back.from[column] ?? -1;
    const onStand = kind === PART.collar && row < inside;
    const same = flat.get(kind);
    if (same !== undefined) {
      color.set(same);
    } else if (onStand && backColor !== undefined) {
      const share = (inside - row) / Math.max(inside - (back.top[column] ?? 0), 1);
      color.set(backColor.trims.findLast(({ from, to }) => share > from && share <= to)?.color ?? backColor.color);
    } else if (kind === PART.collar) {
      const share = collarShare(v[cloth] ?? 0);
      const trim = trims.findLast(({ from, to }) => share > from && share < to);
      color.set(
        trim?.colors[(Math.floor(column / check) + Math.floor(row / check)) % 2 === 0 ? 0 : 1] ??
          (column > half ? otherHalf : collar),
      );
    } else {
      const from = kind === PART.body ? artwork.body : artwork.sleeves;
      const x = (artworkX(u[cloth] ?? 0) - CANVAS.x) * SCALE;
      const y = (artworkY(v[cloth] ?? 0) - CANVAS.y) * SCALE;
      sample(from, x, y, color);
    }
    const here = onStand ? "stand" : NECK.get(kind);
    for (const { on, pixels } of artwork.neck ?? []) {
      if (here !== undefined && on.includes(here)) {
        const opaque = (pixels.data[index * 4 + 3] ?? 0) / 255;
        for (let channel = 0; opaque > 0 && channel < 3; channel++) {
          color[channel] = (color[channel] ?? 0) * (1 - opaque) + (pixels.data[index * 4 + channel] ?? 0) * opaque;
        }
      }
    }
    const lit = lights[shade[index] ?? 0] ?? 0;
    const sheen = SHEEN * (255 - Math.max(color[0] ?? 0, color[1] ?? 0, color[2] ?? 0)) * lit ** 3;
    for (let channel = 0; channel < 3; channel++) {
      out[index * 4 + channel] = (color[channel] ?? 0) * lit + sheen;
    }
    out[index * 4 + 3] = cover;
  }
  return out;
}
