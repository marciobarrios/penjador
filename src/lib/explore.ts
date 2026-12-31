import { COLOR_NAMES } from "./domain";
import type { Color } from "./domain";

export type Filters = {
  q: string;
  decade: number | null;
  maker: string | null;
  country: string | null;
  color: Color | null;
};

export const noFilters: Filters = { q: "", decade: null, maker: null, country: null, color: null };

export type SearchParams = Record<string, string | Array<string> | undefined>;

export const first = (value: string | Array<string> | undefined): string =>
  (Array.isArray(value) ? value[0] : value) ?? "";

/** What the address says, ignoring anything that is not a valid filter. */
export function parseFilters(params: SearchParams): Filters {
  const decade = first(params.decade);
  return {
    q: first(params.q).trim().slice(0, 80),
    decade: /^(18|19|20)\d0$/.test(decade) ? Number(decade) : null,
    maker: first(params.maker).slice(0, 60) || null,
    country: first(params.country).slice(0, 10) || null,
    color: COLOR_NAMES.find((color) => color === first(params.color)) ?? null,
  };
}

/** The address of a filtered page. Without a cursor, so changing a filter starts from the newest. */
export function exploreHref(filters: Filters, change: Partial<Filters> = {}, cursor?: string): string {
  const next = { ...filters, ...change };
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(next)) {
    if (value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  if (cursor !== undefined) {
    params.set("cursor", cursor);
  }
  const query = params.toString();
  return query === "" ? "/explore" : `/explore?${query}`;
}

export const isFiltered = ({ q, ...rest }: Filters) => q !== "" || Object.values(rest).some((value) => value !== null);
