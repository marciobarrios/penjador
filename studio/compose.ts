/** Puts the flat artwork on a template. Pure: pixels in, pixels out. */
import { CANVAS, SCALE } from "./artwork.ts";
import type { Technique } from "./settings.ts";
import type { Spec } from "./spec.ts";
import { PART, artworkX, artworkY, collarShare, light } from "./template.ts";
import type { Template } from "./template.ts";

/** Red, green and blue for each pixel, without transparency. */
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

/** The width of a check of the collar, for a picture 1000 wide. */
const CHECK = 5.5;

/** The column in the middle of the neck, where the two halves of the shirt meet. */
function middle({ width, part }: Template): number {
  let [sum, count] = [0, 0];
  for (const [index, kind] of part.entries()) {
    if (kind === PART.inside) {
      sum += index % width;
      count++;
    }
  }
  return count === 0 ? width / 2 : sum / count;
}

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

/** The shirt cut out, as RGBA at the size of the template. */
export function compose(
  spec: Spec,
  artwork: { body: Pixels; sleeves: Pixels },
  template: Template,
  technique: Technique,
): Uint8ClampedArray {
  const { width, height, u, v, part, shade, alpha } = template;
  const collar = rgb(spec.collar.color);
  const otherHalf = rgb(spec.collar.otherHalf ?? spec.collar.color);
  const half = spec.collar.otherHalf === undefined ? width : middle(template);
  const check = (CHECK * width) / 1000;
  const trims = (spec.collar.trims ?? []).map((trim) => ({
    from: trim.from,
    to: trim.to,
    colors: [rgb(trim.color), rgb(trim.checks ?? trim.color)] as const,
  }));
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
    const kind = part[index] ?? PART.none;
    const same = flat.get(kind);
    if (same !== undefined) {
      color.set(same);
    } else if (kind === PART.collar) {
      const share = collarShare(v[index] ?? 0);
      const [x, y] = [index % width, Math.floor(index / width)];
      const trim = trims.findLast(({ from, to }) => share > from && share < to);
      color.set(
        trim?.colors[(Math.floor(x / check) + Math.floor(y / check)) % 2 === 0 ? 0 : 1] ??
          (x > half ? otherHalf : collar),
      );
    } else {
      const from = kind === PART.body ? artwork.body : artwork.sleeves;
      const x = (artworkX(u[index] ?? 0) - CANVAS.x) * SCALE;
      const y = (artworkY(v[index] ?? 0) - CANVAS.y) * SCALE;
      sample(from, x, y, color);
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
