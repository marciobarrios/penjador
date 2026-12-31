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
  expect(toInput({ ...emptyShirt, season: "1998" }, [])).toBeNull();
  expect(toInput({ ...emptyShirt, club, season: "98" }, [])).toBeNull();
  expect(toInput({ ...emptyShirt, club, season: "1998" }, [])).toMatchObject({
    clubId: 7,
    seasonStart: 1998,
    seasonEnd: 1999,
  });
  expect(toInput({ ...emptyShirt, club, season: "1998", isSingleYear: true }, [])?.seasonEnd).toBe(1998);
});

it("leaves the cutout to the server while it is not ready", () => {
  const club = { id: 7, slug: "x", name: "X", country: null, kind: "club" as const };
  const input = toInput({ ...emptyShirt, club, season: "1998" }, [
    { id: "a", kind: "front", width: 3, height: 4, cutout: null, useCutout: false, isCutting: true },
    { id: "b", kind: "back", width: 3, height: 4, cutout: { width: 1, height: 1 }, useCutout: false },
  ]);
  expect(input?.photos).toEqual([
    { id: "a", useCutout: null },
    { id: "b", useCutout: false },
  ]);
});

it("only keeps the condition of a shirt that is owned", () => {
  const club = { id: 7, slug: "x", name: "X", country: null, kind: "club" as const };
  const signed = { ...emptyShirt, club, season: "1998", condition: "new" as const, isSigned: true, isLimited: true };
  expect(toInput(signed, [])).toMatchObject({ condition: "new", isSigned: true, isLimited: true });
  expect(toInput({ ...signed, state: "wishlist" }, [])).toMatchObject({
    condition: null,
    isSigned: false,
    isLimited: false,
  });
});
