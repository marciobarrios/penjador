import { describe, expect, test } from "bun:test";
import { shirtShape, unclearOutline } from "@/lib/mask";
import type { Shape } from "@/lib/mask";

const SIZE = 200;

/** A mask of rectangles, each from (left, top) to (right, bottom), painted in order. */
function paint(...boxes: Array<[left: number, top: number, right: number, bottom: number, value: number]>): Shape {
  const data = new Uint8Array(SIZE * SIZE);
  for (const [left, top, right, bottom, value] of boxes) {
    for (let row = top; row < bottom; row++) {
      data.fill(value, row * SIZE + left, row * SIZE + right);
    }
  }
  return { data, width: SIZE, height: SIZE };
}
const at = ({ data }: Shape, x: number, y: number) => data[y * SIZE + x];

describe("shirtShape", () => {
  test("keeps the shirt whole and closes the holes a model leaves on a crest", () => {
    const shape = shirtShape(paint([50, 50, 150, 170, 255], [90, 90, 110, 110, 0]));
    expect(at(shape, 100, 100)).toBe(1);
    expect(at(shape, 50, 50)).toBe(1);
    expect(at(shape, 149, 169)).toBe(1);
    expect(at(shape, 49, 100)).toBe(0);
  });

  test("drops the hook of a hanger and anything apart from the shirt", () => {
    const shape = shirtShape(paint([50, 50, 150, 170, 255], [99, 20, 101, 50, 255], [5, 5, 30, 30, 255]));
    expect(at(shape, 100, 25)).toBe(0);
    expect(at(shape, 15, 15)).toBe(0);
    expect(at(shape, 100, 60)).toBe(1);
  });

  test("finds nothing in an empty mask", () => {
    const empty = paint();
    expect(shirtShape(empty).data.every((value) => value === 0)).toBe(true);
    expect(unclearOutline(empty, shirtShape(empty))).toBe(1);
  });
});

test("unclearOutline tells a sharp outline from a faded one", () => {
  const sharp = paint([50, 50, 150, 170, 255]);
  expect(unclearOutline(sharp, shirtShape(sharp))).toBe(0);
  // The right half fades: 120 inside against 90 outside.
  const faded = paint([100, 40, 180, 180, 90], [50, 50, 100, 170, 255], [100, 50, 150, 170, 120]);
  expect(unclearOutline(faded, shirtShape(faded))).toBeGreaterThan(0.4);
});
