import "server-only";
import { seasonLabel } from "@/lib/domain";
import type { Color, KitKind, Pattern } from "@/lib/domain";
import { canonicalMaker, slugify } from "@/lib/normalize";
import type { Db } from "./db";

export type KitInput = {
  clubId: number;
  seasonStart: number;
  seasonEnd: number;
  kind: KitKind;
  maker: string | null;
  sponsor: string | null;
  colors: Array<Color>;
  pattern: Pattern;
};

/**
 * The catalogue entry for a shirt, created when nobody added it before. An existing entry keeps its data, except
 * for the gaps this person can fill: changing it for everyone is up to the admins.
 */
export async function findOrCreateKit(db: Db, input: KitInput, userId: string): Promise<number | null> {
  const club = await db.query<{ slug: string }>("select slug from clubs where id = $1", [input.clubId]);
  const [found] = club.rows;
  if (found === undefined) {
    return null;
  }
  const maker = input.maker === null ? null : canonicalMaker(input.maker);
  // Goalkeeper and special shirts can be several a season. The maker and sponsor tell most of them apart.
  const existing = await db.query<{ id: number }>(
    `select id from kits
     where club_id = $1 and season_start = $2 and kind = $3 and status <> 'merged'
       and ($3 in ('home', 'away', 'third') or (colors = $4 and maker is not distinct from $5))
     order by id limit 1`,
    [input.clubId, input.seasonStart, input.kind, input.colors, maker],
  );
  const [kit] = existing.rows;
  if (kit !== undefined) {
    await db.query(
      `update kits set maker = coalesce(maker, $2), sponsor = coalesce(sponsor, $3),
         colors = case when colors = '{}' then $4 else colors end
       where id = $1 and status = 'pending'`,
      [kit.id, maker, input.sponsor, input.colors],
    );
    return kit.id;
  }
  const base = slugify(`${found.slug} ${seasonLabel(input.seasonStart, input.seasonEnd)} ${input.kind}`);
  const created = await db.query<{ id: number }>(
    `insert into kits (slug, club_id, season_start, season_end, kind, maker, sponsor, colors, pattern, created_by)
     values (
       case when exists (select 1 from kits where slug = $1) then $1 || '-' || substr(gen_random_uuid()::text, 1, 4) else $1 end,
       $2, $3, $4, $5, $6, $7, $8, $9, $10)
     -- Two people adding the same shirt at once end up with the same entry.
     on conflict (club_id, season_start, kind) where status <> 'merged' and kind in ('home', 'away', 'third')
       do update set maker = coalesce(kits.maker, excluded.maker)
     returning id`,
    [
      base,
      input.clubId,
      input.seasonStart,
      input.seasonEnd,
      input.kind,
      maker,
      input.sponsor,
      input.colors,
      input.pattern,
      userId,
    ],
  );
  return created.rows[0]?.id ?? null;
}
