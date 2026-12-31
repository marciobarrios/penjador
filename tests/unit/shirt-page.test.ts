import { expect, test } from "bun:test";
import { candidates, parseShirtPage } from "../../src/lib/shirt-page";

const path = (id: number) => `/en/teams/e/example/old-example-football-shirt-s${id}.html`;
const item = (id: number, years: string, kind: string) => `<li itemprop="associatedMedia" itemscope>
  <a href="${path(id)}"><img src="/img/shirts/1/example_${id}.jpg" alt=""></a>
  <span class="year">${years}</span><br /> ${kind}</li>`;

test("reads the shirts in a club's page, and leaves out what is no match shirt", () => {
  const html = `<ul>${[
    item(1, "1991 - 1993", "Away"),
    item(2, "1994", "Third (3)"),
    item(3, "1995 - 1996", "Training"),
    item(4, "no year", "Home"),
  ].join("\n")}</ul>`;
  expect(parseShirtPage(html)).toEqual([
    { path: path(1), photo: "/img/shirts/1/example_1.jpg", start: 1991, end: 1993, kind: "away" },
    { path: path(2), photo: "/img/shirts/1/example_2.jpg", start: 1994, end: 1994, kind: "third" },
  ]);
  expect(parseShirtPage("<p>Another page</p>")).toEqual([]);
});

test("compares with the shirts of those years, the nearest first", () => {
  const shirts = [1980, 1988, 1990, 1992, 1998].map((start) => ({ start, end: start + 1 }));
  const starts = (years: Parameters<typeof candidates>[1], limit = 10) =>
    candidates(shirts, years, limit).map(({ start }) => start);
  expect(starts({ season: 1992, range: null })).toEqual([1992, 1990, 1988]);
  // The years of the brands are worth more than the season the model remembers, which only puts them in order.
  expect(starts({ season: 1992, range: { start: 1988, end: 1996 } })).toEqual([1992, 1990, 1988]);
  expect(starts({ season: 1992, range: { start: 1997, end: 1999 } })).toEqual([1998]);
  expect(starts({ season: 1992, range: null }, 1)).toEqual([1992]);
  expect(starts({ season: null, range: null })).toEqual([]);
  expect(candidates([{ start: 1985, end: 1999 }], { season: 1992, range: null }, 10)).toEqual([]);
});
