import { expect, test } from "bun:test";
import { clubSearch, normalize } from "@/lib/normalize";

test("names are compared without the letters people cannot type", () => {
  expect(normalize("Kasımpaşa")).toBe("kasimpasa");
  expect(normalize("Malmö FF")).toBe("malmo ff");
  expect(normalize("Widzew Łódź")).toBe("widzew lodz");
  expect(normalize("Brøndby IF")).toBe("brondby if");
});

test("a club is found by its aliases, with or without the words all clubs share", () => {
  expect(clubSearch("FC Barcelona", ["Barça"])).toBe("fc barcelona | barcelona | barca");
});
