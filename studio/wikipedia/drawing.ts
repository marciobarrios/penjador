/**
 * Reads a kit drawing of Wikipedia as the layers of a spec. Models count stripes badly, and here there is nothing to
 * guess: the body is 38 points wide and 53 high.
 */
import type { Layer } from "../spec.ts";
import type { Color, Grid, Run } from "./pixels.ts";
import { cloth, mode, palette, runs } from "./pixels.ts";

/** What the drawing says, and what of it could not be written as layers. */
export interface Reading {
  body: Array<Layer>;
  sleeves: Array<Layer>;
  cuffs: string | null;
  /** The colours of the cloth, the main one first. */
  colors: Array<Color>;
  layout: "plain" | "vertical" | "horizontal";
  /** The colours of the cloth from one point to another, across a plain or striped shirt or down one with hoops. */
  lines: Array<Color>;
  /** Shapes that follow no rule, copied point by point. */
  traced: number;
  problems: Array<string>;
}

export const BODY = { width: 38, height: 59 };
export const ARM = { width: 31, height: 59 };
/** Where the shoulder starts and the hem ends in the drawing. */
const TOP = 6;
const HEM = 57;
/** The part of the body under the collar and its logos. */
const CHEST = 22;
/** The part under the sponsor. */
const BELLY = 43;
const unitX = (x: number): number => Math.round((210 + (x * 566) / BODY.width) * 10) / 10;
const unitY = (y: number): number => Math.round((78 + ((y - TOP) * 702) / (HEM - TOP + 1)) * 10) / 10;

// What touches the edge of the drawing goes on past the edge of the cloth.
const pastX = (x: number): number => (x <= 0 ? 150 : x >= BODY.width ? 840 : unitX(x));
const pastY = (y: number): number => (y <= TOP ? 40 : y >= HEM ? 820 : unitY(y));

/** A logo in the drawing is no bigger than this; the library has better ones. */
const LOGO = 70;
const TOO_MANY = 8;

type Part = { value: number; points: Array<readonly [number, number]> };

function parts(width: number, height: number, valueAt: (x: number, y: number) => number | null): Array<Part> {
  const seen = new Set<number>();
  const found: Array<Part> = [];
  for (let start = 0; start < width * height; start += 1) {
    const value = valueAt(start % width, Math.floor(start / width));
    if (value === null || seen.has(start)) {
      continue;
    }
    seen.add(start);
    const queue = [start];
    const points: Array<readonly [number, number]> = [];
    for (let index = queue.pop(); index !== undefined; index = queue.pop()) {
      const [x, y] = [index % width, Math.floor(index / width)];
      points.push([x, y]);
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ] as const) {
        const next = ny * width + nx;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height && !seen.has(next) && valueAt(nx, ny) === value) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    found.push({ value, points });
  }
  return found;
}

type Corner = readonly [number, number];
const key = (x: number, y: number): string => `${x},${y}`;
const average = (list: ReadonlyArray<{ share: number }>): number =>
  list.reduce((sum, { share }) => sum + share, 0) / list.length;

const far = ([x, y]: Corner, [ax, ay]: Corner, [bx, by]: Corner): number => {
  const length = Math.hypot(bx - ax, by - ay);
  return length === 0 ? Math.hypot(x - ax, y - ay) : Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length;
};

/** Drops the corners that are less than `tolerance` away from the line without them: steps become slopes. */
function simplify(line: ReadonlyArray<Corner>, tolerance: number): Array<Corner> {
  const [first, last] = [line[0], line.at(-1)];
  if (first === undefined || last === undefined || line.length < 3) {
    return [...line];
  }
  let [worst, most] = [0, 0];
  for (const [index, corner] of line.entries()) {
    const away = far(corner, first, last);
    if (away > most) {
      [worst, most] = [index, away];
    }
  }
  return most <= tolerance
    ? [first, last]
    : [...simplify(line.slice(0, worst + 1), tolerance).slice(0, -1), ...simplify(line.slice(worst), tolerance)];
}

/** The outer edge of some points, clockwise, as corners. */
export function outline(points: ReadonlyArray<readonly [number, number]>): Array<Corner> {
  const inside = new Set(points.map(([x, y]) => key(x, y)));
  const [x0, y0] = points.toSorted((a, b) => a[1] - b[1] || a[0] - b[0])[0] ?? [0, 0];
  const corners: Array<Corner> = [];
  let [x, y, dx, dy] = [x0, y0, 1, 0];
  do {
    corners.push([x, y]);
    [x, y] = [x + dx, y + dy];
    // The points ahead on the left and on the right of the way we go.
    const cell = (side: 1 | -1): boolean => {
      const cx = x + (dx - side * dy - 1) / 2;
      const cy = y + (dy + side * dx - 1) / 2;
      return inside.has(key(cx, cy));
    };
    if (cell(-1)) {
      [dx, dy] = [dy, -dx];
    } else if (!cell(1)) {
      [dx, dy] = [-dy, dx];
    }
  } while (x !== x0 || y !== y0 || dx !== 1 || dy !== 0);
  return corners;
}

function shapeOf(points: ReadonlyArray<readonly [number, number]>, color: Color): Layer {
  const corners = outline(points);
  const middle = Math.floor(corners.length / 2);
  const line = [
    ...simplify(corners.slice(0, middle + 1), 1.05).slice(0, -1),
    ...simplify([...corners.slice(middle), ...corners.slice(0, 1)], 1.05).slice(0, -1),
  ];
  return {
    type: "shape",
    color: cloth(color),
    path: `${line.map(([cx, cy], index) => `${index === 0 ? "M" : "L"}${pastX(cx)} ${pastY(cy)}`).join("")}Z`,
  };
}

const isBar = (run: Run, base: number): boolean => run.value !== base;

function bars(all: ReadonlyArray<Run>, base: number, colors: ReadonlyArray<Color>, vertical: boolean): Array<Layer> {
  const offset = vertical ? 0 : TOP;
  const past = vertical ? pastX : pastY;
  return [...new Set(all.filter((run) => isBar(run, base)).map((run) => run.value))].map((value) => ({
    type: "bars",
    direction: vertical ? "vertical" : "horizontal",
    color: cloth(colors[value] ?? [0, 0, 0]),
    bars: all
      .filter((run) => run.value === value)
      .map(({ from, to }) => [past(from + offset), Math.round((past(to + offset) - past(from + offset)) * 10) / 10]),
  }));
}

/** Stripes of the maker along the shoulder: at least two thin lines of one colour with cloth between them. */
function shoulderStripes(lines: ReadonlyArray<number>, base: number): number | null {
  const thin = runs(lines).filter((run) => run.value !== base && run.to - run.from <= 2);
  const found = mode(thin.map((run) => run.value));
  return thin.filter((run) => run.value === found.value).length >= 2 ? found.value : null;
}

const STRIPES = (color: Color): Layer => ({
  type: "shoulder-lines",
  color: cloth(color),
  at: [17, 34, 51],
  width: 9,
});

const chevrons = (color: Color): Layer => ({
  type: "shoulder-repeat",
  piece: "patterns/hummel-chevron",
  color: cloth(color),
  at: 16.5,
  width: 33,
  every: 36,
  starts: [20.5, 24.5],
});

function readBody(grid: Grid, found: Reading, threeStripes: boolean): void {
  const { colors, of } = palette(grid.at.filter((_, index) => index >= grid.width * TOP && index < grid.width * HEM));
  const values = grid.at.map(of);
  const at = (x: number, y: number): number => values[y * grid.width + x] ?? 0;
  const rows = Array.from({ length: HEM - CHEST }, (_, index) => CHEST + index);
  const columns = Array.from({ length: grid.width }, (_, index) => index);
  // Below the sponsor, which would hide the stripes.
  const low = rows.filter((y) => y >= BELLY);
  const byColumn = columns.map((x) => mode(low.map((y) => at(x, y))));
  // Near the neck, only the sides are cloth.
  const byRow = Array.from({ length: HEM - TOP }, (_, index) =>
    mode(columns.filter((x) => index + TOP >= CHEST || x < 7 || x >= grid.width - 7).map((x) => at(x, index + TOP))),
  );
  const share = (some: ReadonlyArray<number>): number => mode(some.flatMap((y) => columns.map((x) => at(x, y)))).share;
  const whole = mode(rows.flatMap((y) => columns.map((x) => at(x, y))));
  const [vertical, horizontal] = [average(byColumn), average(byRow.slice(CHEST - TOP))];
  // A stripe at the side goes up to the shoulder. A panel does not, and is copied as a shape.
  const goesUp = (x: number): boolean =>
    mode(Array.from({ length: 12 }, (_, index) => Number(at(x, 10 + index) === byColumn[x]?.value))).value === 1;
  const reaches = (some: ReadonlyArray<number>): boolean => some.filter(goesUp).length >= 2;
  const sides = reaches([1, 2, 3]) && reaches([grid.width - 2, grid.width - 3, grid.width - 4]);
  // How much better each way explains the drawing than a single colour does.
  const [upright, level] = [
    vertical < 0.8 || !sides ? 0 : vertical - share(low),
    horizontal < 0.8 ? 0 : horizontal - share(rows),
  ];
  found.layout = Math.max(upright, level) < 0.08 ? "plain" : upright >= level ? "vertical" : "horizontal";

  const lines =
    found.layout === "vertical" ? byColumn : found.layout === "horizontal" ? byRow : byColumn.map(() => whole);
  const base = found.layout === "plain" ? whole.value : mode(lines.map(({ value }) => value)).value;
  const color = (value: number): Color => colors[value] ?? [255, 255, 255];
  found.body.push({ type: "fill", color: cloth(color(base)) });
  if (found.layout !== "plain") {
    found.body.push(...bars(runs(lines.map(({ value }) => value)), base, colors, found.layout === "vertical"));
  }
  found.lines = lines.map(({ value }) => color(value));
  const order = [base, ...lines.map(({ value }) => value)];
  found.colors = [...new Set(order)].map(color);

  const expected = (x: number, y: number): number =>
    found.layout === "horizontal" ? (lines[y - TOP]?.value ?? base) : (lines[x]?.value ?? base);
  const side = (x: number): Array<number> =>
    Array.from({ length: 9 }, (_, index) =>
      at(x, TOP + index) === expected(x, TOP + index) ? -1 : at(x, TOP + index),
    );
  const stripes = !threeStripes ? [null] : [2, 3, grid.width - 4].map((x) => shoulderStripes(side(x), -1));
  const striped = stripes[0] !== null && stripes[0] === stripes[2] ? stripes[0] : null;

  const isNeck = (x: number, y: number): boolean => y < CHEST - 3 && x > 6 && x < grid.width - 7;
  // Another colour all along the shoulders, also under the collar.
  const isYoke = (y: number): boolean =>
    columns.every((x) => isNeck(x, y) || at(x, y) === at(0, y)) &&
    [11, grid.width - 12].every((x) => at(x, 15) === at(0, y));
  const rest = parts(grid.width, HEM, (x, y) => {
    const value = isNeck(x, y) ? (isYoke(y) ? at(0, y) : expected(x, y)) : at(x, y);
    const plain = y < TOP || value === expected(x, y);
    return plain || (striped !== null && y < TOP + 9 && value === striped) ? null : value;
  });
  const shapes = rest
    .filter(({ points }) => {
      const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
      const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const full = points.length / ((right - left + 1) * (bottom - top + 1));
      if (top >= CHEST - 2 && bottom <= BELLY && full < 0.65) {
        return false; // The letters of a wide sponsor.
      }
      const touches = left === 0 || right === grid.width - 1;
      if (left === right) {
        return false; // A seam.
      }
      return touches ? points.length >= 6 : points.length > LOGO;
    })
    .toSorted((a, b) => b.points.length - a.points.length);
  const loose = rest.filter(({ points }) => points.some(([, y]) => y > BELLY));
  const fine = shapes.length > TOO_MANY || loose.length > 14;
  if (fine) {
    found.problems.push("The print of the cloth is too fine to copy from Wikipedia's drawing.");
  }
  if (!fine) {
    found.traced = shapes.length;
    for (const { value, points } of shapes) {
      found.body.push(shapeOf(points, color(value)));
      if (!found.colors.includes(color(value))) {
        found.colors.push(color(value));
      }
    }
  }
  if (striped !== null) {
    found.body.push(STRIPES(color(striped)));
  }
}

const ALONG = 24;
const ACROSS = 24;
/** Units from the shoulder to the end of the sleeve, and from its top edge to the armpit. */
const LENGTH = 160;
const DEPTH = 215;

function readSleeve(grid: Grid, found: Reading, maker: string): void {
  // The corners of the sleeve in the drawing: shoulder, end of the top edge, armpit and end of the lower edge.
  const point = (along: number, across: number): Color => {
    const x = (1 - across) * (30 - 19 * along) + across * (30 - 9 * along);
    const y = (1 - across) * (5 + 18 * along) + across * (31 + 4 * along);
    return grid.at[Math.round(y) * grid.width + Math.round(x)] ?? [255, 255, 255];
  };
  const samples = Array.from({ length: ALONG }, (_, a) =>
    Array.from({ length: ACROSS }, (__, b) => point(0.05 + (0.85 * a) / (ALONG - 1), 0.08 + (0.84 * b) / (ACROSS - 1))),
  );
  const { colors, of } = palette(samples.flat());
  const values = samples.map((line) => line.map(of));
  const color = (value: number): Color => colors[value] ?? [255, 255, 255];
  const whole = mode(values.flat());
  const rings = values.map((line) => mode(line));
  const lines = Array.from({ length: ACROSS }, (_, b) => mode(values.map((line) => line[b] ?? 0)));
  const base = whole.value;
  found.sleeves.push({ type: "fill", color: cloth(color(base)) });

  // The chevrons of Hummel: along the top of the sleeve, dark and light take turns.
  const top = values.map((row) => row.slice(0, 3));
  const ground = mode(top.flat()).value;
  const others = top.map((row) => row.find((value) => value !== ground) ?? ground);
  const mark =
    maker === "Hummel" && runs(others).length >= 3 ? mode(others.filter((value) => value !== ground)).value : null;
  const pushChevrons = (): void => {
    if (mark !== null) {
      found.body.push(chevrons(color(mark)));
      found.sleeves.push(chevrons(color(mark)));
    }
  };
  const [ring, line] = [average(rings), average(lines)];
  if (Math.max(ring, line) < 0.8) {
    found.problems.push("The sleeves have a design that could not be read.");
  }
  if (line > ring && line - whole.share >= 0.04) {
    const all = runs(lines.map(({ value }) => value));
    const striped =
      maker !== "Adidas"
        ? null
        : shoulderStripes(
            lines.slice(0, 9).map(({ value }) => value),
            base,
          );
    if (striped !== null) {
      found.sleeves.push(STRIPES(color(striped)));
    }
    for (const run of all.filter(({ value }) => value !== base && value !== striped)) {
      const [from, to] = [run.from === 0 ? -0.1 : run.from / ACROSS, run.to === ACROSS ? 1.2 : run.to / ACROSS];
      found.sleeves.push({
        type: "shoulder-lines",
        color: cloth(color(run.value)),
        at: [Math.round(((from + to) / 2) * DEPTH)],
        width: Math.round((to - from) * DEPTH),
      });
    }
    pushChevrons();
    return;
  }
  const all = runs(rings.map(({ value }) => value));
  for (const run of all.filter(({ value }) => value !== base)) {
    const [from, to] = [run.from === 0 ? -0.3 : run.from / ALONG, run.to / ALONG];
    if (run.to === ALONG) {
      found.cuffs = cloth(color(run.value));
    }
    found.sleeves.push({
      type: "cuff-lines",
      color: cloth(color(run.value)),
      at: [Math.round((1 - (from + to) / 2) * LENGTH)],
      width: Math.max(5, Math.round((to - from) * LENGTH)),
    });
  }
  pushChevrons();
}

/** The colours of the cloth under a logo, without those it hardly touches. In units of the artwork. */
export function colorsUnder(
  { layout, lines }: Pick<Reading, "layout" | "lines">,
  { x, y, width, height }: { x: number; y: number; width: number; height: number },
): Array<Color> {
  const position = (index: number): number => (layout === "horizontal" ? unitY(index + TOP + 0.5) : unitX(index + 0.5));
  const [middle, size] = layout === "horizontal" ? [y, height] : [x, width];
  const touched = lines.filter((_, index) => Math.abs(position(index) - middle) <= Math.max(size / 2, 8));
  const { colors, of } = palette(touched);
  return colors.filter((_, which) => touched.filter((color) => of(color) === which).length >= touched.length * 0.2);
}

/** The maker says how to read what is on the shoulders: three stripes or chevrons. */
export function readDrawing(body: Grid, arm: Grid, maker = ""): Reading {
  const found: Reading = {
    body: [],
    sleeves: [],
    cuffs: null,
    colors: [],
    layout: "plain",
    lines: [],
    traced: 0,
    problems: [],
  };
  readBody(body, found, maker === "Adidas");
  readSleeve(arm, found, maker);
  return found;
}
