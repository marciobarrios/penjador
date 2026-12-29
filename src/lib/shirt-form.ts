import type { ShirtInput } from "@/actions/shirts";
import type { Club } from "@/server/clubs";
import type { Suggestion } from "@/server/identify";
import type { ShirtDetail, ShirtPhoto } from "./shirt";

export type FormPhoto = Pick<ShirtPhoto, "id" | "kind" | "cutout" | "useCutout">;

/** The shirt as it is edited: numbers that can be half typed are text. */
export type ShirtValues = Omit<
  ShirtInput,
  | "clubId"
  | "seasonStart"
  | "seasonEnd"
  | "priceCents"
  | "photos"
  | "maker"
  | "sponsor"
  | "player"
  | "number"
  | "size"
  | "labelCode"
> & {
  club: Club | null;
  season: string;
  isSingleYear: boolean;
  price: string;
  photos: Array<FormPhoto>;
  maker: string;
  sponsor: string;
  player: string;
  number: string;
  size: string;
  labelCode: string;
};

export const emptyShirt: ShirtValues = {
  club: null,
  season: "",
  isSingleYear: false,
  kind: "home",
  maker: "",
  sponsor: "",
  colors: [],
  pattern: "solid",
  state: "owned",
  visibility: "public",
  player: "",
  number: "",
  size: "",
  condition: null,
  version: null,
  longSleeves: false,
  labelCode: "",
  notes: "",
  price: "",
  boughtOn: null,
  photos: [],
};

export function fromSuggestion(suggestion: Suggestion, photos: Array<FormPhoto>): ShirtValues {
  return {
    ...emptyShirt,
    photos,
    club: suggestion.club,
    season: suggestion.season === null ? "" : String(suggestion.season),
    isSingleYear: suggestion.club?.kind === "national",
    kind: suggestion.kind ?? "home",
    maker: suggestion.maker ?? "",
    sponsor: suggestion.sponsor ?? "",
    colors: suggestion.colors,
    pattern: suggestion.pattern,
    player: suggestion.player ?? "",
    number: (suggestion.number ?? "").slice(0, 4),
    longSleeves: suggestion.longSleeves,
  };
}

export function fromShirt(shirt: ShirtDetail): ShirtValues {
  const { kit, club, purchase } = shirt;
  return {
    club: { id: shirt.clubId, slug: club.slug, name: club.name, country: club.country, kind: "club" },
    season: String(kit.seasonStart),
    isSingleYear: kit.seasonStart === kit.seasonEnd,
    kind: kit.kind,
    maker: kit.maker ?? "",
    sponsor: kit.sponsor ?? "",
    colors: kit.colors,
    pattern: kit.pattern,
    state: shirt.state,
    visibility: shirt.visibility,
    player: shirt.player ?? "",
    number: shirt.number ?? "",
    size: shirt.size ?? "",
    condition: shirt.condition,
    version: shirt.version,
    longSleeves: shirt.longSleeves,
    labelCode: shirt.labelCode ?? "",
    notes: shirt.notes,
    price: purchase === null || purchase.priceCents === null ? "" : String(purchase.priceCents / 100),
    boughtOn: purchase?.boughtOn ?? null,
    photos: shirt.photos,
  };
}

/** Amounts as people type them: "45", "45.50" or "45,5". Null when it is not an amount. */
export function toCents(text: string): number | null {
  const match = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  return match === null ? null : Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** What the server takes, or null when the team or the season are missing. */
export function toInput(values: ShirtValues): ShirtInput | null {
  const { club, season, isSingleYear, price, photos, ...rest } = values;
  if (club === null || !/^\d{4}$/.test(season)) {
    return null;
  }
  const seasonStart = Number(season);
  return {
    ...rest,
    clubId: club.id,
    seasonStart,
    seasonEnd: isSingleYear ? seasonStart : seasonStart + 1,
    priceCents: toCents(price),
    photos: photos.map(({ id, useCutout }) => ({ id, useCutout })),
  };
}
