import { describe, expect, it } from "bun:test";
import { checkAndSuggest, crossCheck, rulesOut, sameSponsor, suggestSeason } from "@/lib/cross-check";
import type { Period } from "@/lib/cross-check";

const lorient: Array<Period> = [
  { kind: "maker", value: "Duarig", start: 2007, end: 2010 },
  { kind: "maker", value: "Macron", start: 2011, end: 2013 },
  { kind: "sponsor", value: "La Trinitaine", start: 2009, end: 2010 },
  { kind: "sponsor", value: "Virgin Mobile", start: 2008, end: 2008 },
];

describe("crossCheck", () => {
  it("narrows the season to the years both brands share", () => {
    const result = crossCheck(lorient, { season: 2009, maker: "DUARIG", sponsor: "Biscuits La Trinitaine" });
    expect(result).toEqual({
      maker: "confirmed",
      sponsor: "confirmed",
      season: "confirmed",
      range: { start: 2009, end: 2010 },
    });
  });

  it("flags a season the shirt cannot be from and suggests the closest that fits", () => {
    const result = crossCheck(lorient, { season: 2004, maker: "Duarig", sponsor: "La Trinitaine" });
    expect(result.season).toBe("conflict");
    expect(suggestSeason(2004, result.range)).toBe(2009);
  });

  it("does not call a season confirmed because it falls in a long deal", () => {
    const deal: Array<Period> = [{ kind: "maker", value: "Kappa", start: 1992, end: 1997 }];
    expect(crossCheck(deal, { season: 1995, maker: "Kappa", sponsor: null }).season).toBe("unknown");
  });

  it("reports a maker the club did not wear that year", () => {
    expect(crossCheck(lorient, { season: 2009, maker: "Nike", sponsor: null }).maker).toBe("conflict");
  });

  it("stays silent about years the table does not cover", () => {
    expect(crossCheck(lorient, { season: 1985, maker: "Adidas", sponsor: null }).maker).toBe("unknown");
  });

  it("knows nothing about a club without a table", () => {
    const result = crossCheck([], { season: 1994, maker: "Dida", sponsor: "Orangine" });
    expect(result).toEqual({ maker: "unknown", sponsor: "unknown", season: "unknown", range: null });
  });
});

it("matches sponsors printed in different ways, but not parts of words", () => {
  expect(sameSponsor("Poujoulat", "Cheminées Poujoulat")).toBe(true);
  expect(sameSponsor("Qatar Airways", "QatarAirways")).toBe(true);
  expect(sameSponsor("Sharp", "Sharpe & Co")).toBe(false);
  expect(sameSponsor("", "Pirelli")).toBe(false);
});

it("suggests a season only when the shirt leaves one option", () => {
  expect(suggestSeason(null, { start: 1998, end: 1998 })).toBe(1998);
  expect(suggestSeason(null, { start: 1998, end: 2001 })).toBeNull();
  expect(suggestSeason(1999, null)).toBe(1999);
});

it("judges the season it suggests, not the one the model read", () => {
  const gladbach: Array<Period> = [
    { kind: "maker", value: "Asics", start: 1992, end: 1994 },
    { kind: "sponsor", value: "Diebels", start: 1994, end: 1996 },
  ];
  const { season, check } = checkAndSuggest(gladbach, { season: 1995, maker: "Asics", sponsor: "Diebels" });
  expect(season).toBe(1994);
  expect(check.season).toBe("confirmed");
});

it("rules a club out only when it knows what they wore that season", () => {
  expect(rulesOut(lorient, { season: 2009, maker: "Nike", sponsor: null })).toBe(true);
  expect(rulesOut(lorient, { season: 2009, maker: "Duarig", sponsor: "La Trinitaine" })).toBe(false);
  expect(rulesOut(lorient, { season: 1985, maker: "Nike", sponsor: "Opel" })).toBe(false);
  expect(rulesOut([], { season: 2019, maker: "Adidas", sponsor: "Qatar Airways" })).toBe(false);
});
