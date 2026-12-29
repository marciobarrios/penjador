import { describe, expect, test } from "bun:test";
import { readable } from "../../studio/wikipedia/draft.ts";
import { ARM, BODY, colorsUnder, outline, readDrawing } from "../../studio/wikipedia/drawing.ts";
import type { Color, Grid } from "../../studio/wikipedia/pixels.ts";
import { cloth, contrast, fromHex, over, palette, runs } from "../../studio/wikipedia/pixels.ts";
import { firstDrawing, seasonTitle } from "../../studio/wikipedia/seasons.ts";
import type { SeasonKit } from "../../studio/wikipedia/seasons.ts";
import { sample } from "../../studio/wikipedia/make.ts";
import { readNeck } from "../../studio/wikipedia/neck.ts";

const RED: Color = [200, 20, 40];
const BLUE: Color = [20, 40, 160];
const WHITE: Color = [255, 255, 255];
const grid = (size: { width: number; height: number }, at: (x: number, y: number) => Color): Grid => ({
  ...size,
  at: Array.from({ length: size.width * size.height }, (_, index) =>
    at(index % size.width, Math.floor(index / size.width)),
  ),
});
const sleeve = grid(ARM, () => BLUE);

/** A shirt whose neck is open down to a row, in the shape of a V, with the contour Wikipedia draws. */
const open = (depth: number, around: (x: number, y: number) => Color | null): Grid =>
  grid(BODY, (x, y) => {
    const away = Math.abs(x - 18.5) - 0.5;
    const edge = depth - y;
    if (y < 5 || away < edge) {
      return WHITE;
    }
    return y === 5 || (y <= depth && away < edge + 1) ? [0, 0, 0] : (around(away - edge, y) ?? RED);
  });
const kit = (id: string, year: number, fame: number): SeasonKit => ({
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the rest is not read
  club: { wikidata_id: id, name: id, fame } as SeasonKit["club"],
  year,
  season: String(year),
  article: "",
  url: "",
  drawing: { body: "", leftArm: "", rightArm: "", bodyColor: "", leftArmColor: "", rightArmColor: "" },
});

describe("reading a kit drawing", () => {
  test("counts the stripes, and the first one goes on past the edge", () => {
    const { layout, body } = readDrawing(
      grid(BODY, (x) => (x % 8 < 4 ? RED : BLUE)),
      sleeve,
    );
    expect(layout).toBe("vertical");
    const bars = body.find((layer) => layer.type === "bars");
    expect(bars?.type === "bars" && bars.bars.length).toBeGreaterThanOrEqual(4);
  });

  test("a sponsor across the chest does not hide the stripes", () => {
    const { layout, body } = readDrawing(
      grid(BODY, (x, y) => (y > 28 && y < 36 && x > 5 && x < 32 ? WHITE : x % 8 < 4 ? RED : BLUE)),
      sleeve,
    );
    expect(layout).toBe("vertical");
    expect(body.filter((layer) => layer.type === "bars")).toHaveLength(1);
  });

  test("hoops are hoops", () => {
    expect(
      readDrawing(
        grid(BODY, (_, y) => (y % 10 < 5 ? RED : WHITE)),
        sleeve,
      ).layout,
    ).toBe("horizontal");
  });

  test("a small crest is left out, and a panel at the side is copied", () => {
    const crest = readDrawing(
      grid(BODY, (x, y) => (x > 25 && x < 31 && y > 14 && y < 21 ? WHITE : RED)),
      sleeve,
    );
    expect(crest.body).toHaveLength(1);
    const panel = readDrawing(
      grid(BODY, (x, y) => (x < 5 && y > 20 ? WHITE : RED)),
      sleeve,
    );
    expect(panel.body.some((layer) => layer.type === "shape" || layer.type === "bars")).toBe(true);
  });

  test("a cuff of another colour is found", () => {
    // The end of the sleeve is the line from (11, 23) to (21, 35).
    const cuffed = grid(ARM, (x, y) => ((x - 11) * 12 - (y - 23) * 10 < 40 ? WHITE : BLUE));
    expect(
      readDrawing(
        grid(BODY, () => RED),
        cuffed,
      ).cuffs,
    ).toBe(cloth(WHITE));
  });

  test("a logo has under it only the stripes it touches", () => {
    const halves = readDrawing(
      grid(BODY, (x) => (x < 19 ? RED : BLUE)),
      sleeve,
    );
    expect(colorsUnder(halves, { x: 350, y: 250, width: 80, height: 50 })).toEqual([RED]);
    expect(colorsUnder(halves, { x: 493, y: 420, width: 300, height: 80 })).toHaveLength(2);
  });

  test("the outline of a square has four sides", () => {
    const corners = outline([
      [2, 3],
      [3, 3],
      [2, 4],
      [3, 4],
    ]);
    expect(corners).toHaveLength(8);
    expect(corners).toContainEqual([4, 5]);
  });
});

describe("colours", () => {
  test("transparent points show the colour of the cloth", () => {
    const { at } = over(new Uint8Array([255, 0, 0, 255, 0, 0, 0, 0]), 2, 1, BLUE, 2);
    expect(at).toEqual([[255, 0, 0], BLUE]);
  });

  test("shades are one colour", () => {
    expect(palette([RED, [210, 25, 45], BLUE]).colors).toHaveLength(2);
    expect(runs([1, 1, 2])).toEqual([
      { value: 1, from: 0, to: 2 },
      { value: 2, from: 2, to: 3 },
    ]);
  });

  test("the red of a screen becomes that of a shirt, and quiet colours stay", () => {
    expect(cloth(fromHex("#ff0000"))).toBe("#c71e2c");
    expect(cloth(fromHex("#810b19"))).toBe("#810b19");
  });

  test("logos can be read on every stripe", () => {
    expect(contrast(fromHex(readable([RED, WHITE], [RED, WHITE]).color), WHITE)).toBeGreaterThan(3);
    expect(readable([RED], [RED, [0, 0, 0]])).toEqual({ color: cloth([251, 251, 251]), outline: null });
    expect(readable([WHITE, [0, 0, 0]], [WHITE, [0, 0, 0]]).outline).not.toBeNull();
  });
});

describe("reading a neck", () => {
  test("a V without a collar has the colour of the shirt", () => {
    const neck = readNeck(
      open(14, () => null),
      RED,
    );
    expect(neck).toMatchObject({ shape: "v", main: RED, trim: null });
  });

  test("a V with a collar of another colour", () => {
    const neck = readNeck(
      open(14, (away, y) => (away < 5 && y < 19 && y > 4 ? BLUE : null)),
      RED,
    );
    expect(neck).toMatchObject({ shape: "v", main: BLUE });
  });
});

test("one season of each club, without choosing", () => {
  const kits = [kit("a", 1990, 1), kit("a", 1991, 1), kit("b", 1990, 9), kit("c", 1990, 5)];
  const chosen = sample(kits, ({ club }) => (club.name === "c" ? null : "Adidas"), 5);
  expect(chosen.map(({ club }) => club.name)).toEqual(["b", "a"]);
  expect(sample(kits.toReversed(), () => "Adidas", 5).map(({ year }) => year)).toHaveLength(3);
});

describe("season articles", () => {
  test("titles", () => {
    expect(seasonTitle("Arsenal F.C.", 1999, false)).toBe("1999–2000 Arsenal F.C. season");
    expect(seasonTitle("Arsenal F.C.", 1980, false)).toBe("1980–81 Arsenal F.C. season");
    expect(seasonTitle("SE Palmeiras", 1996, true)).toBe("1996 SE Palmeiras season");
  });

  test("the first kit is the home shirt", () => {
    const text = `{{Infobox football club season
| pattern_la1 = _arm | pattern_b1 = _body9192h<!-- old -->
| leftarm1 = F00 | body1 = #0E3887
| pattern_b2 = _away }}`;
    expect(firstDrawing(text)).toEqual({
      body: "_body9192h",
      leftArm: "_arm",
      rightArm: "",
      bodyColor: "#0e3887",
      leftArmColor: "#ff0000",
      rightArmColor: "#ffffff",
    });
    expect(firstDrawing("{{Infobox football club season}}")).toBeNull();
  });
});
