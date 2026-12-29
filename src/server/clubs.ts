import "server-only";
import type { Period } from "@/lib/cross-check";
import { clubKey, normalize } from "@/lib/normalize";
import { query } from "./db";

export type Club = { id: number; slug: string; name: string; country: string | null; kind: "club" | "national" };

/** Clubs by name or alias, best match first. Fame breaks ties: "Barcelona" is rarely the one in Ecuador. */
export async function searchClubs(text: string, limit = 8): Promise<Array<Club>> {
  const words = normalize(text);
  if (words.length < 2) {
    return [];
  }
  return query<Club>(
    `select id, slug, name, country, kind from clubs
     where search like '%' || $1 || '%' or search like '%' || $2 || '%' or word_similarity($1, search) > 0.6
     order by
       (' | ' || search || ' | ' like '% | ' || $1 || ' | %') desc,
       (' | ' || search || ' | ' like '% | ' || $2 || ' | %') desc,
       (search like '%' || $1 || '%') desc,
       fame desc
     limit $3`,
    [words, clubKey(text), limit],
  );
}

export async function periodsOf(clubId: number): Promise<Array<Period>> {
  return query<Period>(
    `select kind, value, start_year as start, end_year as "end" from club_kit_periods where club_id = $1 order by start_year`,
    [clubId],
  );
}

/** Clubs that wore both brands at the same time: often enough to name a shirt the model does not know. */
export async function clubsWearing(maker: string, sponsor: string): Promise<Array<Club & { start: number }>> {
  return query<Club & { start: number }>(
    `select c.id, c.slug, c.name, c.country, c.kind, max(greatest(m.start_year, s.start_year)) as start
     from club_kit_periods s
     join club_kit_periods m on m.club_id = s.club_id and m.kind = 'maker' and m.value_key = $1
       and m.start_year <= s.end_year and s.start_year <= m.end_year
     join clubs c on c.id = s.club_id
     where s.kind = 'sponsor' and (s.value_key = $2 or ' ' || $2 || ' ' like '% ' || s.value_key || ' %'
       or ' ' || s.value_key || ' ' like '% ' || $2 || ' %')
     group by c.id
     order by c.fame desc
     limit 4`,
    [normalize(maker), normalize(sponsor)],
  );
}
