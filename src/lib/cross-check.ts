import { canonicalMaker, normalize } from "./normalize";

/** Who made or sponsored a club's shirts. Years are the ones a season starts in, both included. */
export type Period = { kind: "maker" | "sponsor"; value: string; start: number; end: number };

export type Verdict =
  /** The catalogue agrees. */
  | "confirmed"
  /** The catalogue says something else. */
  | "conflict"
  /** The catalogue knows nothing about it. */
  | "unknown";

export type CrossCheck = {
  maker: Verdict;
  sponsor: Verdict;
  season: Verdict;
  /** Seasons that fit what is printed on the shirt. Null when the catalogue cannot narrow them down. */
  range: { start: number; end: number } | null;
};

const contains = (long: string, short: string) => ` ${long} `.includes(` ${short} `);

/** Sponsors are printed in many ways: "La Trinitaine" and "Biscuits La Trinitaine" are the same one. */
export function sameSponsor(a: string, b: string): boolean {
  const [first, second] = [normalize(a), normalize(b)];
  if (first === "" || second === "") {
    return false;
  }
  return contains(first, second) || contains(second, first) || first.replaceAll(" ", "") === second.replaceAll(" ", "");
}

const sameMaker = (a: string, b: string) => normalize(canonicalMaker(a)) === normalize(canonicalMaker(b));

function check(periods: ReadonlyArray<Period>, kind: Period["kind"], read: string | null, year: number | null) {
  const known = periods.filter((period) => period.kind === kind);
  if (read === null || known.length === 0) {
    return { verdict: "unknown" as const, matches: [] };
  }
  const matches = known.filter(({ value }) => (kind === "maker" ? sameMaker(value, read) : sameSponsor(value, read)));
  if (matches.length > 0) {
    return { verdict: "confirmed" as const, matches };
  }
  // The table may not reach back to this shirt, and then it proves nothing.
  const covered = year !== null && known.some(({ start, end }) => start <= year && year <= end);
  return { verdict: covered ? ("conflict" as const) : ("unknown" as const), matches };
}

/** Compares what the model read on a shirt with the years its club wore that maker and that sponsor. */
export function crossCheck(
  periods: ReadonlyArray<Period>,
  read: { season: number | null; maker: string | null; sponsor: string | null },
): CrossCheck {
  const maker = check(periods, "maker", read.maker, read.season);
  const sponsor = check(periods, "sponsor", read.sponsor, read.season);
  const windows = overlaps(maker.matches, sponsor.matches);
  if (windows.length === 0) {
    return { maker: maker.verdict, sponsor: sponsor.verdict, season: "unknown", range: null };
  }
  const { season } = read;
  const range =
    windows.find(({ start, end }) => season !== null && start <= season && season <= end) ??
    windows.toSorted((a, b) => distance(a, season) - distance(b, season))[0];
  const fits = season !== null && range.start <= season && season <= range.end;
  return {
    maker: maker.verdict,
    sponsor: sponsor.verdict,
    // Fitting in a ten-year deal says little about which of the ten seasons it is.
    season: fits ? (range.end - range.start <= 1 ? "confirmed" : "unknown") : season === null ? "unknown" : "conflict",
    range,
  };
}

/** Whether the catalogue rules a club out: it knows what they wore that season, and it was something else. */
export function rulesOut(periods: ReadonlyArray<Period>, read: Parameters<typeof crossCheck>[1]): boolean {
  const { maker, sponsor } = crossCheck(periods, read);
  return maker === "conflict" || sponsor === "conflict";
}

type Years = { start: number; end: number };

function distance({ start, end }: Years, year: number | null): number {
  return year === null ? 0 : Math.max(start - year, year - end, 0);
}

function overlaps(makers: ReadonlyArray<Period>, sponsors: ReadonlyArray<Period>): Array<Years> {
  if (makers.length === 0 || sponsors.length === 0) {
    return [...makers, ...sponsors].map(({ start, end }) => ({ start, end }));
  }
  return makers.flatMap((maker) =>
    sponsors.flatMap((sponsor) => {
      const start = Math.max(maker.start, sponsor.start);
      const end = Math.min(maker.end, sponsor.end);
      return start <= end ? [{ start, end }] : [];
    }),
  );
}

/** The season to suggest: the one the model read, or the closest one that fits the shirt. */
export function suggestSeason(season: number | null, range: Years | null): number | null {
  if (range === null) {
    return season;
  }
  if (season === null) {
    return range.start === range.end ? range.start : null;
  }
  return Math.min(Math.max(season, range.start), range.end);
}

/** The season to suggest and what the catalogue says of it, which may not be the one the model read. */
export function checkAndSuggest(periods: ReadonlyArray<Period>, read: Parameters<typeof crossCheck>[1]) {
  const season = suggestSeason(read.season, crossCheck(periods, read).range);
  return { season, check: crossCheck(periods, { ...read, season }) };
}
