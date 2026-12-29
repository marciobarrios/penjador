/** Colours and grids of the tiny kit drawings of Wikipedia. Only arithmetic: no files, no network. */

export type Color = readonly [number, number, number];

/** The colour of each point, by row. */
export interface Grid {
  width: number;
  height: number;
  at: ReadonlyArray<Color>;
}

/** Colours closer than this are the same one, shaded. */
const SAME = 48;

export const toHex = (color: Color): string =>
  `#${color.map((one) => Math.round(one).toString(16).padStart(2, "0")).join("")}`;

export const fromHex = (hex: string): Color => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

export const distance = (a: Color, b: Color): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** From 0, black, to 1, white, as the eye sees it. */
export const luminance = ([red, green, blue]: Color): number => {
  const linear = [red, green, blue].map((one) => (one / 255) ** 2.2);
  return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
};

export const contrast = (a: Color, b: Color): number => {
  const [low = 0, high = 0] = [luminance(a), luminance(b)].toSorted((one, other) => one - other);
  return (high + 0.05) / (low + 0.05);
};

/** Puts a drawing with transparency on a plain colour. */
export function over(rgba: Uint8Array, width: number, height: number, base: Color, columns: number): Grid {
  const at = Array.from({ length: columns * height }, (_, index): Color => {
    const x = index % columns;
    const start = (Math.floor(index / columns) * width + x) * 4;
    const alpha = x < width ? (rgba[start + 3] ?? 0) / 255 : 0;
    const mix = (channel: 0 | 1 | 2): number => (rgba[start + channel] ?? 0) * alpha + base[channel] * (1 - alpha);
    return [mix(0), mix(1), mix(2)];
  });
  return { width: columns, height, at };
}

/** The few colours of a drawing, the most frequent first, and which of them each point has. */
export function palette(points: ReadonlyArray<Color>): { colors: Array<Color>; of: (color: Color) => number } {
  const counts = new Map<string, number>();
  for (const point of points) {
    const hex = toHex(point);
    counts.set(hex, (counts.get(hex) ?? 0) + 1);
  }
  const colors: Array<Color> = [];
  for (const [hex] of [...counts].toSorted((a, b) => b[1] - a[1])) {
    const color = fromHex(hex);
    if (!colors.some((one) => distance(one, color) < SAME)) {
      colors.push(color);
    }
  }
  const nearest = (color: Color): number => {
    let best = 0;
    for (const [index, one] of colors.entries()) {
      if (distance(one, color) < distance(colors[best] ?? one, color)) {
        best = index;
      }
    }
    return best;
  };
  return { colors, of: nearest };
}

/** The value that appears most, and which share of the total it is. */
export function mode(values: ReadonlyArray<number>): { value: number; share: number } {
  const counts = new Map<number, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const [value, count] = [...counts].toSorted((a, b) => b[1] - a[1])[0] ?? [0, 0];
  return { value, share: values.length === 0 ? 0 : count / values.length };
}

export type Run = { value: number; from: number; to: number };

/** Neighbours with the same value, together. `to` is not included. */
export function runs(values: ReadonlyArray<number>): Array<Run> {
  const found: Array<Run> = [];
  for (const [index, value] of values.entries()) {
    const last = found.at(-1);
    if (last?.value === value) {
      last.to = index + 1;
    } else {
      found.push({ value, from: index, to: index + 1 });
    }
  }
  return found;
}

const linear = (one: number): number => (one <= 0.04045 ? one / 12.92 : ((one + 0.055) / 1.055) ** 2.4);
const gamma = (one: number): number => (one <= 0.0031308 ? one * 12.92 : 1.055 * one ** (1 / 2.4) - 0.055);

const back = (value: number): number => Math.min(255, Math.max(0, gamma(Math.max(0, value)) * 255));

/** Wikipedia paints with the pure colours of a screen. Cloth is never that bright, nor that black or white. */
export function cloth(color: Color): string {
  const [r, g, b] = [linear(color[0] / 255), linear(color[1] / 255), linear(color[2] / 255)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const c = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const chroma = Math.hypot(a, c);
  const calm = chroma > 0.17 ? 0.17 + (chroma - 0.17) * 0.35 : chroma;
  const share = chroma === 0 ? 0 : calm / chroma;
  const dim = chroma > 0.17 ? lightness - (chroma - 0.17) * 0.55 : lightness;
  // The red of a screen is orange next to that of a shirt.
  const hue = Math.atan2(c, a);
  const red = chroma > 0.17 && hue > 0.42 && hue < 0.56;
  const L = Math.min(0.988, Math.max(0.205, red ? dim - 0.045 : dim));
  const [A, B] = red ? [calm * Math.cos(0.42), calm * Math.sin(0.42)] : [a * share, c * share];
  const long = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const medium = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const short = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return toHex([
    back(4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short),
    back(-1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short),
    back(-0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short),
  ]);
}
