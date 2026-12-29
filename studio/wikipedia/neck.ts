/**
 * Reads the neck of a kit drawing. The contour is a black line: inside it is the opening, and a polo collar has two
 * wings with a contour of their own. Gemini 2.5 Flash took that line for the colour of the collar, so this is code.
 */
import type { Color, Grid } from "./pixels.ts";
import { distance, mode, palette } from "./pixels.ts";

export interface Neck {
  shape: "round" | "v" | "folded";
  main: Color;
  trim: Color | null;
  /** Which part of the height of the collar the trim takes: 0 is the seam and 1 the free edge. */
  trimAt: readonly [number, number];
}

/** The rows where the neck can be. */
const ROWS = { from: 5, to: 21 };
const BLACK: Color = [0, 0, 0];
/** Some draw it in navy. */
const isLine = (color: Color): boolean => Math.max(...color) < 100;
/** Where the contour of a round neck ends. Wikipedia draws it on every shirt, also across a V. */
const BACK = 8;
/** The rows of the belly, where nothing hides the cloth. */
const BELLY = { from: 43, to: 57 };
/** How far from the opening a collar can go. */
const REACH = 9;

/** Points of the opening: everything the contour separates from the cloth. */
function opening({ width, at }: Grid): Set<number> {
  const inside = new Set<number>();
  const middle = width / 2 - 1;
  const queue = [middle, ROWS.from * width + middle, (ROWS.from + 1) * width + middle];
  // Under that contour, a V goes on in white until its own contour.
  const below = Array.from({ length: ROWS.to - BACK }, (_, index) => at[(BACK + 1 + index) * width + middle] ?? BLACK);
  const end = below.findIndex(isLine);
  if (end > 0 && below.slice(0, end).every((color) => distance(color, [255, 255, 255]) < 90)) {
    queue.push((BACK + 1) * width + middle, (BACK + 1) * width + middle + 1);
  }
  for (let index = queue.pop(); index !== undefined; index = queue.pop()) {
    const [x, y] = [index % width, Math.floor(index / width)];
    const color = at[index];
    if (color === undefined || inside.has(index) || y > ROWS.to || x < 6 || x > width - 7 || isLine(color)) {
      continue;
    }
    inside.add(index);
    queue.push(index + width, index - 1, index + 1);
  }
  return inside;
}

/** `body` has the contour drawn on it, and `cloth` is the main colour of the shirt. */
export function readNeck(body: Grid, cloth: Color): Neck {
  const { width, at } = body;
  const inside = opening(body);
  const rows = [...new Set([...inside].map((index) => Math.floor(index / width)))].toSorted((a, b) => a - b);
  const span = (y: number): Array<number> =>
    [...inside].filter((index) => Math.floor(index / width) === y).map((index) => index % width);

  const columns = Array.from({ length: width }, (_, x) => {
    const points = at.filter(
      (__, index) => index % width === x && index >= BELLY.from * width && index < BELLY.to * width,
    );
    const { colors, of } = palette(points);
    return colors[mode(points.map(of)).value] ?? cloth;
  });

  // Walks outwards from the opening: the contour, the collar, and for a polo the contour of the wing.
  const wings: Array<Color> = [];
  const rings: Array<Array<Color>> = [[], [], [], []];
  let sides = 0;
  for (const step of [-1, 1] as const) {
    let widest = 0;
    for (const y of rows.filter((row) => row > ROWS.from + 1)) {
      const xs = span(y);
      const edge = step === -1 ? Math.min(...xs) : Math.max(...xs);
      const out = Array.from({ length: REACH }, (_, index) => {
        const x = edge + step * (index + 1);
        const color = at[y * width + x] ?? cloth;
        return { color, plain: distance(color, columns[x] ?? cloth) < 60 };
      });
      const last = out.findLastIndex(({ color, plain }) => !plain && isLine(color));
      if (last < REACH - 1 && last >= 3) {
        widest = Math.max(widest, last);
        wings.push(...out.slice(1, last).map(({ color }) => color));
      }
    }
    sides += widest >= 3 ? 1 : 0;
  }
  if (sides === 2) {
    const filling = wings.filter((color) => !isLine(color));
    // With hardly anything but lines, the collar itself is black.
    const { colors, of } = palette(filling.length * 2 < wings.length ? wings : filling);
    const second = filling.filter((color) => colors.length > 1 && of(color) === 1).length;
    return {
      shape: "folded",
      main: colors[0] ?? cloth,
      trim: second >= 5 ? (colors[1] ?? null) : null,
      trimAt: [0.8, 1.01],
    };
  }

  // Down from the opening: one point of contour, and then the collar.
  for (const x of span(ROWS.from + 1)) {
    const lowest = Math.max(
      ...[...inside].filter((index) => index % width === x).map((index) => Math.floor(index / width)),
    );
    for (const [index, ring] of rings.entries()) {
      const color = at[(lowest + 2 + index) * width + x] ?? cloth;
      ring.push(distance(color, columns[x] ?? cloth) < 60 ? cloth : color);
    }
  }
  const { colors, of } = palette([...rings.flat(), cloth]);
  const own = of(cloth);
  const bands: Array<number> = [];
  for (const { value, share } of rings.map((ring) => mode(ring.map(of)))) {
    if (share < 0.45 || (value === own && bands.length > 0)) {
      break;
    }
    bands.push(value);
  }
  const others = bands.filter((value) => value !== own);
  const main = others.length === 0 ? own : mode(others).value;
  const trim = bands.find((value) => value !== main);
  const place = trim === undefined ? 0 : bands.indexOf(trim);
  return {
    shape: span(rows.at(-1) ?? ROWS.from).length <= 4 ? "v" : "round",
    main: colors[main] ?? cloth,
    trim: trim === undefined ? null : (colors[trim] ?? null),
    // The first ring is the free edge.
    trimAt: [1 - (place + 1) / bands.length, place === 0 ? 1.01 : 1 - place / bands.length],
  };
}
