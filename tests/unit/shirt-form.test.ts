import { expect, it } from "bun:test";
import { emptyShirt, toCents, toInput } from "@/lib/shirt-form";

it.each([
  ["45", 4500],
  ["45.5", 4550],
  ["45,05", 4505],
  [" 120 ", 12_000],
  ["", null],
  ["a lot", null],
  ["1.234,00", null],
])("reads the price %j", (text, cents) => {
  expect(toCents(text)).toBe(cents);
});

it("needs a team and a whole year", () => {
  const club = { id: 7, slug: "x", name: "X", country: null, kind: "club" as const };
  expect(toInput({ ...emptyShirt, season: "1998" })).toBeNull();
  expect(toInput({ ...emptyShirt, club, season: "98" })).toBeNull();
  expect(toInput({ ...emptyShirt, club, season: "1998" })).toMatchObject({
    clubId: 7,
    seasonStart: 1998,
    seasonEnd: 1999,
  });
  expect(toInput({ ...emptyShirt, club, season: "1998", isSingleYear: true })?.seasonEnd).toBe(1998);
});
