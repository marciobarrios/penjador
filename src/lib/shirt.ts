import type { Color, Condition, KitKind, Pattern, PhotoKind, ShirtState, Version, Visibility } from "./domain";

/** What a shirt needs to hang on a rail or in a grid. */
export type ShirtCard = {
  id: string;
  state: ShirtState;
  visibility: Visibility;
  club: { name: string; slug: string; country: string | null };
  kit: {
    slug: string;
    seasonStart: number;
    seasonEnd: number;
    kind: KitKind;
    maker: string | null;
    sponsor: string | null;
    colors: Array<Color>;
    pattern: Pattern;
  };
  player: string | null;
  number: string | null;
  photo: CardPhoto | null;
  owner: { username: string; displayName: string };
  likes: number;
  likedByViewer: boolean;
};

export type CardPhoto = { id: string; isCutout: boolean; width: number; height: number };

export type ShirtPhoto = {
  id: string;
  kind: PhotoKind;
  width: number;
  height: number;
  cutout: { width: number; height: number } | null;
  useCutout: boolean;
};

export type ShirtDetail = ShirtCard & {
  ownerId: string;
  kitId: number;
  clubId: number;
  kitStatus: "pending" | "approved" | "merged";
  referenceUrl: string | null;
  size: string | null;
  condition: Condition | null;
  version: Version | null;
  longSleeves: boolean;
  labelCode: string | null;
  notes: string;
  photos: Array<ShirtPhoto>;
  createdAt: Date;
  /** Only filled for the owner. */
  purchase: { priceCents: number | null; currency: string; boughtOn: string | null } | null;
};

export const photoUrl = (id: string, variant: "full" | "card" | "cutout" | "cutout-card") =>
  `/api/photos/${id}/${variant}`;

/** A plain search on Football Kit Archive. Their site asks not to be read by programs, so people open it themselves. */
export function kitSearchUrl(club: string, season: string, kind: string): string {
  const words = `site:footballkitarchive.com ${club} ${season} ${kind}`;
  return `https://duckduckgo.com/?${new URLSearchParams({ q: words })}`;
}
