import { decadeOf } from "./domain";
import type { KitKind, Version } from "./domain";

/** What badges need to know about one shirt someone owns. */
export type BadgeFact = {
  clubId: number;
  isNational: boolean;
  country: string | null;
  season: number;
  kind: KitKind;
  maker: string | null;
  version: Version | null;
};

export const BADGE_GOALS = {
  first: 1,
  ten: 10,
  fifty: 50,
  hundred: 100,
  decades: 5,
  countries: 10,
  national: 5,
  loyal: 5,
  fullSet: 3,
  keeper: 3,
  matchWorn: 1,
  makers: 5,
} as const;
export type BadgeId = keyof typeof BADGE_GOALS;
export const BADGE_IDS = Object.keys(BADGE_GOALS).filter((id): id is BadgeId => id in BADGE_GOALS);

export type Badge = { id: BadgeId; goal: number; progress: number; isEarned: boolean };

const distinct = (values: ReadonlyArray<unknown>) => new Set(values.filter((value) => value !== null)).size;

/** The longest run of seasons in a row. */
function longestRun(seasons: ReadonlySet<number>): number {
  let longest = 0;
  for (const season of seasons) {
    if (seasons.has(season - 1)) {
      continue;
    }
    let length = 1;
    while (seasons.has(season + length)) {
      length += 1;
    }
    longest = Math.max(longest, length);
  }
  return longest;
}

function groupBy<T>(
  facts: ReadonlyArray<BadgeFact>,
  key: (fact: BadgeFact) => string,
  value: (fact: BadgeFact) => T,
): Array<Set<T>> {
  const groups = new Map<string, Set<T>>();
  for (const fact of facts) {
    const group = groups.get(key(fact)) ?? new Set<T>();
    groups.set(key(fact), group.add(value(fact)));
  }
  return [...groups.values()];
}

const SET_KINDS: ReadonlySet<KitKind> = new Set(["home", "away", "third"]);

export function badgesFor(facts: ReadonlyArray<BadgeFact>): Array<Badge> {
  const count = facts.length;
  const progress: Record<BadgeId, number> = {
    first: count,
    ten: count,
    fifty: count,
    hundred: count,
    decades: distinct(facts.map(({ season }) => decadeOf(season))),
    countries: distinct(facts.map(({ country }) => country)),
    national: distinct(facts.filter(({ isNational }) => isNational).map(({ clubId }) => clubId)),
    loyal: Math.max(
      0,
      ...groupBy(
        facts,
        ({ clubId }) => String(clubId),
        ({ season }) => season,
      ).map((seasons) => longestRun(seasons)),
    ),
    fullSet: Math.max(
      0,
      ...groupBy(
        facts.filter(({ kind }) => SET_KINDS.has(kind)),
        ({ clubId, season }) => `${clubId}/${season}`,
        ({ kind }) => kind,
      ).map((kinds) => kinds.size),
    ),
    keeper: facts.filter(({ kind }) => kind === "goalkeeper").length,
    matchWorn: facts.filter(({ version }) => version === "match_worn").length,
    makers: distinct(facts.map(({ maker }) => maker)),
  };
  return BADGE_IDS.map((id) => {
    const goal = BADGE_GOALS[id];
    return { id, goal, progress: Math.min(progress[id], goal), isEarned: progress[id] >= goal };
  });
}
