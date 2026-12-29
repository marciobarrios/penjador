import "server-only";
import { seasonLabel } from "@/lib/domain";
import type { Color, KitKind, Pattern } from "@/lib/domain";
import { canonicalMaker, normalize, slugify } from "@/lib/normalize";
import { KIT_FIELDS } from "@/lib/shirt";
import type { KitField, SavedKit } from "@/lib/shirt";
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
 * The catalogue entry for a shirt, created when nobody added it before. People can correct an entry they made
 * while only they use it. Otherwise it keeps its data, except for the gaps this person can fill: changing it for
 * everyone is up to the admins. `kept` says where the entry still differs from what this person wrote.
 */
export async function findOrCreateKit(
  db: Db,
  input: KitInput,
  userId: string,
): Promise<(SavedKit & { id: number }) | null> {
  const club = await db.query<{ slug: string }>("select slug from clubs where id = $1", [input.clubId]);
  const [found] = club.rows;
  if (found === undefined) {
    return null;
  }
  const maker = input.maker === null ? null : canonicalMaker(input.maker);
  // Goalkeeper and special shirts can be several a season. The maker and colours tell most of them apart.
  // The lock makes a merge of this entry wait, or this wait for the merge and then not find it.
  const existing = await db.query<{ id: number }>(
    `select id from kits
     where club_id = $1 and season_start = $2 and kind = $3 and status <> 'merged'
       and ($3 in ('home', 'away', 'third') or (colors = $4 and maker is not distinct from $5))
     order by id limit 1 for no key update`,
    [input.clubId, input.seasonStart, input.kind, input.colors, maker],
  );
  const [kit] = existing.rows;
  if (kit !== undefined) {
    await db.query(
      `with mine as (
         select k.created_by = $6 and not exists (select 1 from shirts where kit_id = k.id and owner_id <> $6) as only
         from kits k where k.id = $1
       )
       update kits set
         maker = case when mine.only then $2 else coalesce(maker, $2) end,
         sponsor = case when mine.only then $3 else coalesce(sponsor, $3) end,
         colors = case when mine.only or colors = '{}' then $4 else colors end,
         pattern = case when mine.only then $5 else pattern end,
         season_end = case when mine.only then $7 else season_end end
       from mine where id = $1 and status = 'pending'`,
      [kit.id, maker, input.sponsor, input.colors, input.pattern, userId, input.seasonEnd],
    );
    return savedKit(db, kit.id, input);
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
  return savedKit(db, created.rows[0].id, input);
}

const isSame = (a: string | null, b: string | null) => normalize(a ?? "") === normalize(b ?? "");

async function savedKit(db: Db, id: number, input: KitInput): Promise<SavedKit & { id: number }> {
  const { rows } = await db.query<{
    slug: string;
    maker: string | null;
    sponsor: string | null;
    colors: Array<string>;
    pattern: string;
    season_end: number;
  }>("select slug, maker, sponsor, colors, pattern, season_end from kits where id = $1", [id]);
  const [kit] = rows;
  const same: Record<KitField, boolean> = {
    maker: isSame(kit.maker, input.maker),
    sponsor: isSame(kit.sponsor, input.sponsor),
    colors: kit.colors.join() === input.colors.join(),
    pattern: kit.pattern === input.pattern,
    singleYear: kit.season_end === input.seasonEnd,
  };
  return { id, slug: kit.slug, kept: KIT_FIELDS.filter((field) => !same[field]) };
}

/** Removes an entry this person added by mistake: not reviewed yet, and no shirt uses it any more. */
export async function dropUnusedKit(db: Db, kitId: number, userId: string): Promise<void> {
  await db.query(
    `delete from kits k where k.id = $1 and k.created_by = $2 and k.status = 'pending'
       and not exists (select 1 from shirts where kit_id = k.id)
       and not exists (select 1 from kits where merged_into = k.id)`,
    [kitId, userId],
  );
}
