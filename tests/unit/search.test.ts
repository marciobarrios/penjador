import { expect, it } from "bun:test";
import { readSearch } from "@/lib/search";

it.each([
  ["Juventus 1999", { words: ["juventus"], year: 1999, season: null, kind: null }],
  ["Barça 1998-99", { words: ["barca"], year: null, season: 1998, kind: null }],
  ["98/99 Juventus visitante", { words: ["juventus"], year: null, season: 1998, kind: "away" }],
  ["Milan 1999/2000", { words: ["milan"], year: null, season: 1999, kind: null }],
  ["Milan 99-00 third", { words: ["milan"], year: null, season: 1999, kind: "third" }],
  // Numbers that are part of a name, or no season at all.
  ["Hannover 96", { words: ["hannover", "96"], year: null, season: null, kind: null }],
  ["Schalke 04 1997", { words: ["schalke", "04"], year: 1997, season: null, kind: null }],
  // Alone, it is what they are looking for.
  ["Local", { words: ["local"], year: null, season: null, kind: null }],
] as const)("reads %j", (text, search) => {
  expect(readSearch(text)).toEqual({ ...search, words: [...search.words] });
});
