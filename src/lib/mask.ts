/** Pixels of a mask: 1 inside, 0 outside, in rows. */
export type Shape = { data: Uint8Array; width: number; height: number };

/** How sure a model is that each pixel is shirt, from 0 to 255. Above this it counts. */
const SHIRT = 102;

/** Keeps only the pixels whose square of `radius` around them is all `value`, one direction at a time. */
function spread(shape: Shape, radius: number, value: 0 | 1): Shape {
  const { width, height } = shape;
  let source = shape.data;
  for (const [lines, length, line, step] of [
    [height, width, width, 1],
    [width, height, 1, width],
  ] as const) {
    const target = Uint8Array.from(source);
    for (let index = 0; index < lines; index++) {
      const start = index * line;
      let last = Number.NEGATIVE_INFINITY;
      for (let at = 0; at < length; at++) {
        if (source[start + at * step] === value) {
          last = at;
        }
        if (at - last <= radius) {
          target[start + at * step] = value;
        }
      }
      last = Number.POSITIVE_INFINITY;
      for (let at = length - 1; at >= 0; at--) {
        if (source[start + at * step] === value) {
          last = at;
        }
        if (last - at <= radius) {
          target[start + at * step] = value;
        }
      }
    }
    source = target;
  }
  return { data: source, width, height };
}

const shrink = (shape: Shape, radius: number) => spread(shape, radius, 0);
const grow = (shape: Shape, radius: number) => spread(shape, radius, 1);

/** Marks what is connected to `seed` and has the same value there. Returns how many pixels that is. */
function flood({ data, width, height }: Shape, seed: number, marks: Uint8Array, mark: number): number {
  const value = data[seed];
  const pending = [seed];
  marks[seed] = mark;
  let size = 0;
  for (let pixel = pending.pop(); pixel !== undefined; pixel = pending.pop()) {
    size++;
    const column = pixel % width;
    for (const next of [
      column > 0 ? pixel - 1 : -1,
      column < width - 1 ? pixel + 1 : -1,
      pixel - width,
      pixel + width,
    ]) {
      if (next >= 0 && next < width * height && marks[next] === 0 && data[next] === value) {
        marks[next] = mark;
        pending.push(next);
      }
    }
  }
  return size;
}

/** The largest piece, alone. */
function largest(shape: Shape): Shape {
  const marks = new Uint8Array(shape.data.length);
  let best = { seed: -1, size: 0 };
  for (let pixel = 0; pixel < marks.length; pixel++) {
    if (shape.data[pixel] === 1 && marks[pixel] === 0) {
      const size = flood(shape, pixel, marks, 1);
      if (size > best.size) {
        best = { seed: pixel, size };
      }
    }
  }
  const data = new Uint8Array(marks.length);
  if (best.seed >= 0) {
    flood(shape, best.seed, data, 1);
  }
  return { ...shape, data };
}

/** Closes the holes: whatever is outside but cannot be reached from the edge of the photo. */
function fill(shape: Shape): Shape {
  const { width, height } = shape;
  const outside = new Uint8Array(shape.data.length);
  for (let pixel = 0; pixel < outside.length; pixel++) {
    const column = pixel % width;
    const isEdge = pixel < width || pixel >= width * (height - 1) || column === 0 || column === width - 1;
    if (isEdge && shape.data[pixel] === 0 && outside[pixel] === 0) {
      flood(shape, pixel, outside, 1);
    }
  }
  return { ...shape, data: outside.map((mark) => 1 - mark) };
}

/**
 * One shirt from what the models found: a single piece without holes, and without what is too thin to be cloth, such
 * as the hook and wire of a hanger.
 */
export function shirtShape(mask: Shape): Shape {
  const thin = Math.max(1, Math.round(Math.max(mask.width, mask.height) * 0.009));
  const whole = fill({ ...mask, data: mask.data.map((value) => (value > SHIRT ? 1 : 0)) });
  const core = grow(largest(shrink(whole, thin)), thin + 1);
  return fill({ ...whole, data: core.data.map((value, pixel) => value & (whole.data[pixel] ?? 0)) });
}

/** The share of the outline where the mask fades instead of ending: there the models were guessing. */
export function unclearOutline(mask: Shape, shape: Shape): number {
  const { width, height } = shape;
  const reach = Math.max(1, Math.round(Math.max(width, height) * 0.01));
  let length = 0;
  let unclear = 0;
  for (let row = reach; row < height - reach; row++) {
    for (let column = reach; column < width - reach; column++) {
      const pixel = row * width + column;
      if (shape.data[pixel] === 0) {
        continue;
      }
      for (const step of [1, -1, width, -width]) {
        if (shape.data[pixel + step] === 0) {
          length++;
          if ((mask.data[pixel - step * reach] ?? 0) - (mask.data[pixel + step * reach] ?? 0) < 70) {
            unclear++;
          }
        }
      }
    }
  }
  return length === 0 ? 1 : unclear / length;
}
