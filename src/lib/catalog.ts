import type { Color, KitKind, Pattern } from "./domain";
import type { KitDrawing } from "./drawing";

export type KitSummary = {
  id: number;
  slug: string;
  club: { id: number; name: string; slug: string; country: string | null; isNational: boolean };
  seasonStart: number;
  seasonEnd: number;
  kind: KitKind;
  maker: string | null;
  sponsor: string | null;
  colors: Array<Color>;
  pattern: Pattern;
  isPending: boolean;
  referenceUrl: string | null;
  drawing: KitDrawing | null;
};

export type ClubDetail = {
  id: number;
  name: string;
  slug: string;
  country: string | null;
  isNational: boolean;
  founded: number | null;
  colors: Array<Color>;
  wikipediaUrl: string | null;
};

export type KitPeriod = {
  kind: "maker" | "sponsor";
  value: string;
  start: number;
  end: number;
  sourceUrl: string;
};
