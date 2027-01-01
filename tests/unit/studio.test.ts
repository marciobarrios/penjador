import { describe, expect, test } from "bun:test";
import { drawArtwork, drawOnNeck } from "../../studio/artwork.ts";
import { changedShare } from "../../studio/baseline.ts";
import { compose, join, smooth } from "../../studio/compose.ts";
import type { Pixels } from "../../studio/compose.ts";
import {
  pieceFile,
  pieceNames,
  readLibrary,
  readSpec,
  specIds,
  templateFolder,
  templateName,
} from "../../studio/files.ts";
import { PLANTED } from "../../studio/planted.ts";
import type { Review } from "../../studio/review.ts";
import { ASPECTS } from "../../studio/review.ts";
import { TECHNIQUES } from "../../studio/settings.ts";
import { piecesOf, specSchema } from "../../studio/spec.ts";
import { PART } from "../../studio/template.ts";
import type { Template } from "../../studio/template.ts";
import { score } from "../../studio/trial.ts";

const specs = await Promise.all((await specIds()).map(readSpec));
const [first] = specs;
if (first === undefined) {
  throw new Error("There are no specs");
}

describe("specs", () => {
  test("every piece and template they need exists", async () => {
    for (const spec of specs) {
      await Promise.all(piecesOf(spec).map(pieceFile));
      for (const technique of TECHNIQUES) {
        expect(await Bun.file(`${templateFolder(templateName(technique, spec))}/u.png`).exists()).toBe(true);
      }
    }
  });

  test("browsers can read every drawing of the library", async () => {
    for (const name of await pieceNames()) {
      const file = Bun.file(await pieceFile(name).catch(() => "none"));
      if (file.name?.endsWith(".svg")) {
        const svg = await file.text();
        // Entities that Illustrator declares outside the drawing leave it blank, without an error.
        expect(`${name} ${/&(?!amp;|lt;|gt;|quot;|apos;|#)[^;]*;/.exec(svg)?.[0] ?? "fine"}`).toBe(`${name} fine`);
      }
    }
  });

  test("every spec can be drawn", async () => {
    const library = await readLibrary(specs);
    for (const spec of specs) {
      const both = TECHNIQUES.map((technique) => drawArtwork(spec, library, technique));
      for (const svg of both.flatMap(({ body, sleeves }) => [body, sleeves])) {
        // Without the pieces themselves, where any letters can turn up.
        const drawn = svg.replaceAll(/href="data:[^"]*"/g, "");
        expect(drawn).toStartWith("<svg");
        expect(drawn).not.toMatch(/NaN|undefined/);
      }
    }
  });

  test("nothing but a path gets into a drawing as a path", () => {
    for (const type of ["shape", "line"]) {
      const layer = { type, color: "#ffffff", ...(type === "line" ? { width: 4 } : null) };
      expect(specSchema.safeParse({ ...first, body: [{ ...layer, path: "M0 0L9 9" }] }).success).toBe(true);
      expect(specSchema.safeParse({ ...first, body: [{ ...layer, path: 'M0 0"/><script>' }] }).success).toBe(false);
    }
  });

  test("a drawing on the neck is in thousandths of the width of the picture", () => {
    const layers = [{ type: "line" as const, color: "#123456", width: 2, path: "M400 100L600 100" }];
    const svg = drawOnNeck({ on: ["inside"], layers }, "polo", new Map(), {
      width: 2000,
      height: 1800,
      picture: "photo",
    });
    expect(svg).toContain('viewBox="0 0 1000 900" width="2000" height="1800"');
    expect(svg).toContain('d="M400 100L600 100"');
  });

  test("a line is drawn along its path, with its width and nothing inside", async () => {
    const spec = specSchema.parse({ ...first, body: [{ type: "line", color: "#123456", width: 4, path: "M0 0L9 9" }] });
    const { body } = drawArtwork(spec, await readLibrary([spec]), "photo");
    expect(body).toMatch(
      /<path(?=[^>]*d="M0 0L9 9")(?=[^>]*stroke="#123456")(?=[^>]*stroke-width="4")(?=[^>]*fill="none")/,
    );
  });

  test("a layer of one picture stays out of the other", async () => {
    const layers = [{ type: "fill", color: "#123456" }];
    const spec = specSchema.parse({ ...first, body: [{ type: "only", picture: "3d", layers }] });
    const library = await readLibrary([spec]);
    expect(drawArtwork(spec, library, "3d").body).toContain("#123456");
    expect(drawArtwork(spec, library, "photo").body).not.toContain("#123456");
  });

  test("a misspelt detail is an error, not ignored", () => {
    expect(specSchema.safeParse({ ...first, cuff: "#ffffff" }).success).toBe(false);
  });
});

const plain = (red: number, green: number, blue: number): Pixels => ({
  data: new Uint8Array(Array.from({ length: 4 }, () => [red, green, blue]).flat()),
  width: 2,
  height: 2,
});
/** One pixel of each kind given, fully lit, with the collar pixels at the given share of its height. */
const template = (parts: Array<number>, share = 0): Template => ({
  width: parts.length,
  height: 1,
  u: new Uint16Array(parts.length),
  v: new Uint16Array(parts.length).fill(share * 20_000),
  part: Uint8Array.from(parts),
  shade: new Uint8Array(parts.length).fill(220),
  alpha: new Uint8Array(parts.length).fill(255),
});

describe("compose", () => {
  const artwork = { body: plain(255, 0, 0), sleeves: plain(0, 0, 255) };
  const spec = {
    ...first,
    collar: { color: "#ffffff", trims: [{ from: 0.5, to: 0.8, color: "#ffff00" }] },
    cuffs: undefined,
  };

  test("body and sleeves come from their own artwork, and the sleeve goes on where there are no cuffs", () => {
    const out = compose(spec, artwork, template([PART.body, PART.sleeve, PART.cuff]), "3d");
    expect([...out]).toEqual([255, 0, 0, 255, 0, 0, 255, 255, 0, 0, 255, 255]);
  });

  test("cuffs and trims have their own colours", () => {
    const cuffs = compose({ ...spec, cuffs: "#ff00ff" }, artwork, template([PART.cuff]), "photo");
    expect([...cuffs]).toEqual([255, 0, 255, 255]);
    expect([...compose(spec, artwork, template([PART.collar], 0.6), "photo")]).toEqual([255, 255, 0, 255]);
    expect([...compose(spec, artwork, template([PART.collar], 0.9), "photo")]).toEqual([255, 255, 255, 255]);
  });

  test("the halves of a collar can differ, and they meet in the middle of the neck", () => {
    const halves = { ...spec, collar: { color: "#ffffff", otherHalf: "#ff0000" } };
    const out = compose(halves, artwork, template([PART.collar, PART.inside, PART.collar]), "photo");
    expect(Array.from(out.slice(0, 4))).toEqual([255, 255, 255, 255]);
    expect(Array.from(out.slice(8))).toEqual([255, 0, 0, 255]);
  });

  test("the back of a collar can differ from the front", () => {
    // From top to bottom: the back of the collar, the inside of the shirt and the front of the collar.
    const column = { ...template([PART.collar, PART.collar, PART.inside, PART.collar], 0.6), width: 1, height: 4 };
    const stand = { color: "#ff0000", trims: [{ from: 0.5, to: 1, color: "#0000ff" }] };
    const out = compose({ ...spec, collar: { ...spec.collar, stand } }, artwork, column, "photo");
    expect(Array.from(out.slice(0, 8))).toEqual([0, 0, 255, 255, 255, 0, 0, 255]);
    expect(Array.from(out.slice(12))).toEqual([255, 255, 0, 255]);
  });

  test("what goes on the neck only shows on the parts it is for", () => {
    const parts = template([PART.body, PART.inside, PART.placket]);
    const half = { data: Uint8Array.from([0, 0, 0, 0, 0, 255, 0, 255, 0, 255, 0, 255]), width: 3, height: 1 };
    const neck = [{ on: ["inside", "body"] as const, pixels: half }];
    const plainNeck = { ...spec, inside: "#ffffff", collar: { color: "#ffffff" } };
    const out = compose(plainNeck, { ...artwork, neck }, parts, "photo");
    // Nothing is drawn over the first pixel, and the third is of a part it is not for.
    expect([...out]).toEqual([255, 0, 0, 255, 0, 255, 0, 255, 255, 255, 255, 255]);
  });

  test("a trim can have checks", () => {
    const trims = [{ from: 0.5, to: 1, color: "#ffffff", checks: "#ff0000" }];
    const wide = {
      ...template(
        Array.from({ length: 400 }, () => PART.collar),
        0.9,
      ),
    };
    const out = compose({ ...spec, collar: { color: "#ffffff", trims } }, artwork, wide, "photo");
    const greens = new Set(Array.from({ length: 400 }, (_, index) => out[index * 4 + 1]));
    expect(greens).toEqual(new Set([0, 255]));
  });
});

test("changedShare ignores what the eye does not see", () => {
  const before = new Uint8Array([100, 100, 100, 200, 200, 200]);
  expect(changedShare(before, new Uint8Array([104, 98, 100, 200, 200, 200]))).toBe(0);
  expect(changedShare(before, new Uint8Array([100, 100, 200, 200, 200, 200]))).toBe(0.5);
  expect(changedShare(before, new Uint8Array(3))).toBe(1);
});

describe("trial of the reviewer", () => {
  test("every planted error changes its shirt and leaves a valid spec", () => {
    for (const { shirt, error, change } of PLANTED) {
      const spec = specs.find(({ id }) => id === shirt);
      if (spec === undefined) {
        throw new Error(`There is no ${shirt}`);
      }
      const changed = change(spec);
      expect(specSchema.safeParse(changed).success, `${shirt}: ${error}`).toBe(true);
      expect(JSON.stringify(changed), `${shirt}: ${error}`).not.toBe(JSON.stringify(spec));
    }
  });

  test("finding what is also said of the untouched shirt is doubtful", () => {
    const same = { real: "", drawing: "", verdict: "same" } as const;
    const review = (...different: Array<keyof Review>): Review => {
      const all: Review = {
        clothColors: same,
        pattern: same,
        collarShape: same,
        collarColors: same,
        sleeves: same,
        shoulders: same,
        maker: same,
        crest: same,
        sponsor: same,
      };
      for (const aspect of different) {
        all[aspect] = { ...same, verdict: "different" };
      }
      return all;
    };
    expect(ASPECTS).toHaveLength(9);
    const planted = [
      { shirt: "a", error: "no crest", aspects: ["crest"] },
      { shirt: "a", error: "no sponsor", aspects: ["sponsor"] },
      { shirt: "a", error: "V neck", aspects: ["collarShape"] },
    ] as const;
    const result = score(
      [
        { shirt: "a", error: null, review: review("crest"), costUsd: 1 },
        { shirt: "a", error: "no crest", review: review("crest"), costUsd: 1 },
        { shirt: "a", error: "no sponsor", review: review("sponsor"), costUsd: 1 },
        { shirt: "a", error: "V neck", review: review("crest"), costUsd: 1 },
      ],
      planted,
    );
    expect(result).toEqual({
      planted: 3,
      found: 2,
      missed: ["a: V neck"],
      doubtful: ["a: no crest"],
      untouched: 1,
      clean: 0,
      complaints: ["a: crest"],
      costUsd: 4,
    });
  });
});

test("the two halves of a 3D chest can be joined where the template repeats a sliver", () => {
  const width = 400;
  // A step back of two pixels of cloth in the very middle, on one row.
  const u = Uint16Array.from({ length: width }, (_, x) => 1000 + (x <= 200 ? x : x - 2) * 10);
  const part = new Uint8Array(width).fill(PART.body);
  const joined = join({ u, part, width, height: 1 });
  const steps = Array.from({ length: width - 1 }, (_, x) => (joined[x + 1] ?? 0) - (joined[x] ?? 0));
  expect(Math.min(...steps)).toBeGreaterThan(5);
  expect(joined[0]).toBe(u[0] ?? -1);
  expect(joined[width - 1]).toBe(u[width - 1] ?? -1);
});

test("smoothing the light of a shirt leaves the template as it was", () => {
  const shade = Buffer.from(Array.from({ length: 1000 * 20 }, (_, index) => (index * 7) % 256));
  const before = Buffer.from(shade);
  const smoothed = smooth(shade, { width: 1000, height: 20 }, [[100, 2, 50, 10]]);
  expect(smoothed).not.toEqual(Uint8Array.from(before));
  expect(shade.equals(before)).toBe(true);
});
