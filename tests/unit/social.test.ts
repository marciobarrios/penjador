import { describe, expect, it } from "bun:test";
import { toCsv } from "@/lib/csv";
import { decodeCursor, encodeCursor } from "@/lib/cursor";
import { exploreHref, parseFilters } from "@/lib/explore";

const cells = (value: string) => toCsv([[value]]).slice(1, -2);

describe("csv", () => {
  it.each(["=1+1", "+34 600", "-2", "@SUM(A1)", " =1+1", "\t=1", "\r=1", "＝1", '=HYPERLINK("http://x")'])(
    "never lets %j start a formula",
    (value) => {
      expect(cells(value).startsWith(`"'`)).toBe(true);
    },
  );

  it("guards what a spreadsheet would split into a new cell", () => {
    expect(cells("a;=1+1")).toBe(`"a;'=1+1"`);
    expect(cells("a\n-1")).toBe(`"a\n'-1"`);
  });

  it("leaves ordinary text and numbers as they are, quoted", () => {
    expect(cells('Barça "98", 1-0 = fine')).toBe('"Barça ""98"", 1-0 = fine"');
    expect(toCsv([["a", 45.5, null]])).toBe('\uFEFF"a","45.5",\r\n');
  });
});

describe("cursor", () => {
  const cursor = { at: "2026-12-29 17:43:00.123456+00", id: "0190b1de-0000-4000-8000-000000000000" };

  it("comes back as it went, with every microsecond", () => {
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it.each(["", "!!", btoa("2026~x"), btoa(`2026-99-99 10:00:00+00~${cursor.id}`), btoa(`'; drop~${cursor.id}`)])(
    "refuses %j",
    (text) => {
      expect(decodeCursor(text)).toBeNull();
    },
  );
});

describe("explore address", () => {
  it("keeps only filters that mean something", () => {
    expect(parseFilters({ q: "  barça ", decade: "1995", color: "plaid", maker: ["Kappa", "Nike"] })).toEqual({
      q: "barça",
      decade: null,
      maker: "Kappa",
      country: null,
      color: null,
    });
  });

  it("writes them back, dropping the page", () => {
    const filters = parseFilters({ decade: "1990", color: "red", cursor: "abc" });
    expect(exploreHref(filters)).toBe("/explore?decade=1990&color=red");
    expect(exploreHref(filters, { color: null, decade: null })).toBe("/explore");
    expect(exploreHref(filters, {}, "next")).toBe("/explore?decade=1990&color=red&cursor=next");
  });
});
