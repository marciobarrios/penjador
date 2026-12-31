import "server-only";
import { parseShirtPage, SHIRT_PAGES_SITE } from "@/lib/shirt-page";
import type { ListedShirt } from "@/lib/shirt-page";
import { query, queryOne } from "./db";

const FRESH_FOR = "90 days";
const headers = { "user-agent": "shirt-lookup/1.0" };

async function get(path: string): Promise<Response | null> {
  const response = await fetch(`${SHIRT_PAGES_SITE}${path}`, { headers, signal: AbortSignal.timeout(8000) });
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`${SHIRT_PAGES_SITE} answered ${response.status}`);
  }
  return response;
}

/** The shirts of a club that the site lists. Read once and kept for some months. */
export async function listedShirts(clubId: number): Promise<Array<ListedShirt>> {
  const page = await queryOne<{ path: string; shirts: Array<ListedShirt>; is_fresh: boolean }>(
    `select path, shirts, coalesce(read_at > now() - $2::interval, false) as is_fresh from shirt_pages where club_id = $1`,
    [clubId, FRESH_FOR],
  );
  if (page === null || page.is_fresh) {
    return page?.shirts ?? [];
  }
  const response = await get(page.path);
  const shirts = response === null ? [] : parseShirtPage(await response.text());
  // A page that reads as empty has moved or changed: what was known of it is worth more.
  const known = shirts.length === 0 ? page.shirts : shirts;
  await query("update shirt_pages set shirts = $2, read_at = now() where club_id = $1", [
    clubId,
    JSON.stringify(known),
  ]);
  return known;
}

/** The small picture of a listed shirt, to compare with a photo. It belongs to who took it: it is not kept. */
export async function listedPhoto(shirt: ListedShirt): Promise<Uint8Array | null> {
  const response = await get(shirt.photo);
  // Anything else would spoil the comparison with all the others.
  const isPicture = response?.headers.get("content-type")?.startsWith("image/jpeg") === true;
  return response === null || !isPicture ? null : new Uint8Array(await response.arrayBuffer());
}
