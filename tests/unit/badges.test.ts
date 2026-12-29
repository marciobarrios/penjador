import { describe, expect, it } from "bun:test";
import { BADGE_IDS, badgesFor } from "@/lib/badges";
import type { BadgeFact, BadgeId } from "@/lib/badges";

const shirt = (change: Partial<BadgeFact> = {}): BadgeFact => ({
  clubId: 1,
  isNational: false,
  country: "ES",
  season: 1998,
  kind: "home",
  maker: "Kappa",
  version: null,
  ...change,
});

const of = (facts: Array<BadgeFact>, id: BadgeId) => badgesFor(facts).find((badge) => badge.id === id);

const seasons = (list: Array<number>, clubId = 1) => list.map((season) => shirt({ season, clubId }));

describe("badges", () => {
  it("gives nothing for an empty rail", () => {
    expect(badgesFor([]).filter((badge) => badge.isEarned || badge.progress !== 0)).toEqual([]);
    expect(badgesFor([])).toHaveLength(BADGE_IDS.length);
  });

  it("counts shirts, and never past the goal", () => {
    const eleven = Array.from({ length: 11 }, () => shirt());
    expect(of(eleven, "first")).toMatchObject({ isEarned: true, progress: 1 });
    expect(of(eleven, "ten")).toMatchObject({ isEarned: true, progress: 10 });
    expect(of(eleven, "fifty")).toMatchObject({ isEarned: false, progress: 11 });
  });

  it("counts different decades, countries, makers and national teams", () => {
    const facts = [1975, 1984, 1992, 2003, 2011].map((season, index) =>
      shirt({
        season,
        clubId: index,
        country: ["ES", "IT", "IT", "FR", null][index] ?? null,
        maker: ["Meyba", "Kappa", "Kappa", null, "Umbro"][index] ?? null,
        isNational: index < 2,
      }),
    );
    expect(of(facts, "decades")?.isEarned).toBe(true);
    expect(of(facts, "countries")?.progress).toBe(3);
    expect(of(facts, "makers")?.progress).toBe(3);
    expect(of(facts, "national")?.progress).toBe(2);
  });

  it("needs five seasons in a row of the same club", () => {
    expect(of(seasons([1990, 1991, 1992, 1994, 1995]), "loyal")?.progress).toBe(3);
    expect(of([...seasons([1990, 1991, 1992]), ...seasons([1993, 1994], 2)], "loyal")?.isEarned).toBe(false);
    expect(of(seasons([1994, 1992, 1990, 1993, 1991, 1991]), "loyal")?.isEarned).toBe(true);
  });

  it("completes a set only with home, away and third of one season", () => {
    const home = shirt();
    const away = shirt({ kind: "away" });
    expect(of([home, away, shirt({ kind: "third", season: 1999 })], "fullSet")?.progress).toBe(2);
    expect(of([home, away, shirt({ kind: "third", clubId: 2 })], "fullSet")?.isEarned).toBe(false);
    expect(of([home, away, shirt({ kind: "goalkeeper" })], "fullSet")?.isEarned).toBe(false);
    expect(of([home, away, shirt({ kind: "third" })], "fullSet")?.isEarned).toBe(true);
  });

  it("notices goalkeeper and match-worn shirts", () => {
    const keepers = Array.from({ length: 3 }, () => shirt({ kind: "goalkeeper" }));
    expect(of(keepers, "keeper")?.isEarned).toBe(true);
    expect(of(keepers, "matchWorn")?.isEarned).toBe(false);
    expect(of([shirt({ version: "match_worn" })], "matchWorn")?.isEarned).toBe(true);
  });
});
