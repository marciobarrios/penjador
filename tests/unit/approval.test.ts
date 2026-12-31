import { expect, test } from "bun:test";
import { obstacles } from "../../studio/approval.ts";
import type { Review } from "../../studio/approval.ts";

const version = "0123456789abcdef";
const review = (reviewer: string, changes: Partial<Review> = {}): Review => ({
  reviewer,
  model: "test",
  date: "2026-12-31",
  version,
  photo: "aaaaaaaaaaaaaaaa",
  shirt: "Ajax 1990 home",
  found: [],
  isRightShirt: true,
  guessed: [],
  isRequestDone: null,
  ...changes,
});
const good = {
  spec: { differences: [] },
  version,
  photo: "aaaaaaaaaaaaaaaa",
  shirt: "Ajax 1990 home",
  reviews: [review("a"), review("b")],
  width: 800,
  comment: "",
};

test("two clean reviews of the same pictures by different reviewers are enough", () => {
  expect(obstacles(good)).toEqual([]);
  expect(obstacles({ ...good, reviews: [review("c", { found: ["The crest"] }), ...good.reviews] })).toEqual([]);
});

test("anything else leaves the shirt for a person", () => {
  const cases: Array<Partial<Parameters<typeof obstacles>[0]>> = [
    { spec: { differences: ["The crest"] } },
    { width: 599 },
    { photo: "bbbbbbbbbbbbbbbb" },
    { shirt: "Ajax 1991 home" },
    { width: null },
    { reviews: [] },
    { reviews: [review("a")] },
    { reviews: [review("a"), review("a")] },
    { reviews: [review("a", { version: "fedcba9876543210" }), review("b")] },
    { reviews: [review("a"), review("b", { found: ["The crest"] })] },
    { reviews: [review("a"), review("b", { guessed: ["The crest"] })] },
    { reviews: [review("a"), review("b", { isRightShirt: false })] },
    { comment: "The collar" },
    { comment: "The collar", reviews: [review("a", { isRequestDone: true }), review("b", { isRequestDone: false })] },
  ];
  for (const change of cases) {
    expect(obstacles({ ...good, ...change })).toHaveLength(1);
  }
});

test("what a person asked for has to be confirmed twice", () => {
  const reviews = [review("a", { isRequestDone: true }), review("b", { isRequestDone: true })];
  expect(obstacles({ ...good, comment: "The collar", reviews })).toEqual([]);
});
