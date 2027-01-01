import { expect, test } from "bun:test";
import { readdir, unlink } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { formatFiles, REVIEWS, reviewSchema } from "../../studio/approval.ts";
import type { Review } from "../../studio/approval.ts";

const review = (changes: Partial<Review> = {}): Review => ({
  reviewer: "a",
  model: "test",
  date: "2026-12-31",
  version: "0123456789abcdef",
  photo: "aaaaaaaaaaaaaaaa",
  shirt: "Ajax 1990 home",
  found: [],
  isRightShirt: true,
  guessed: [],
  isRequestDone: null,
  ...changes,
});

test("every review file is a list of valid reviews", async () => {
  const files = (await readdir(REVIEWS)).filter((name) => name.endsWith(".json"));
  expect(files.length).toBeGreaterThan(0);
  for (const name of files) {
    const parsed = z.array(reviewSchema).safeParse(await Bun.file(path.join(REVIEWS, name)).json());
    expect(parsed.success, name).toBe(true);
  }
});

test("the formatter collapses a short guessed list that JSON.stringify writes on several lines", async () => {
  const written = `${JSON.stringify([review({ guessed: ["inside of the collar is hidden"] })], null, 2)}\n`;
  expect(written).toContain('"guessed": [\n');
  const file = path.join(REVIEWS, "_format-fixture.json");
  try {
    await Bun.write(file, written);
    await formatFiles([file]);
    const formatted = await Bun.file(file).text();
    expect(formatted).toContain('"guessed": ["inside of the collar is hidden"]');
    expect(z.array(reviewSchema).parse(JSON.parse(formatted))).toHaveLength(1);
  } finally {
    await unlink(file).catch(() => undefined);
  }
});
