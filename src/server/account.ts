import "server-only";
import type { Condition, KitKind, ShirtState, Version, Visibility } from "@/lib/domain";
import { query, transaction } from "./db";
import { dropUnusedKit } from "./kits";
import { deletePhotos } from "./storage";

export type ExportRow = {
  id: string;
  state: ShirtState;
  club: string;
  country: string | null;
  season_start: number;
  season_end: number;
  kind: KitKind;
  maker: string | null;
  sponsor: string | null;
  player: string | null;
  number: string | null;
  size: string | null;
  condition: Condition | null;
  version: Version | null;
  is_signed: boolean;
  is_limited: boolean;
  long_sleeves: boolean;
  label_code: string | null;
  notes: string;
  price_cents: number | null;
  price_currency: string;
  bought_on: string | null;
  visibility: Visibility;
  created_at: Date;
};

/** Everything a person wrote about their own shirts. */
export async function exportRows(ownerId: string): Promise<Array<ExportRow>> {
  return query<ExportRow>(
    `select s.id, s.state, c.name as club, c.country, k.season_start, k.season_end, k.kind, k.maker, k.sponsor, s.player,
       s.number, s.size, s.condition, s.version, s.is_signed, s.is_limited, s.long_sleeves, s.label_code, s.notes, s.price_cents,
       s.price_currency, s.bought_on::text, s.visibility, s.created_at
     from shirts s join kits k on k.id = s.kit_id join clubs c on c.id = k.club_id
     where s.owner_id = $1 order by s.created_at`,
    [ownerId],
  );
}

/**
 * Removes a person: their photos in storage, everything they wrote, and their sign-in with its sessions.
 * The files go before the change is committed: if anything fails, the account is still there to try again.
 */
export async function eraseAccount(userId: string): Promise<void> {
  await transaction(async (db) => {
    // No new photo or shirt can be tied to this person while they are being removed.
    await db.query("select 1 from profiles where user_id = $1 for update", [userId]);
    const photos = await db.query<{ id: string }>("delete from photos where owner_id = $1 returning id", [userId]);
    await db.query(
      `delete from reports where (target_type = 'profile' and target_id = $1::text)
         or (target_type = 'shirt' and target_id in (select id::text from shirts where owner_id = $1::uuid))
         or (target_type = 'list' and target_id in (select id::text from lists where owner_id = $1::uuid))`,
      [userId],
    );
    const shirts = await db.query<{ kit_id: number }>("delete from shirts where owner_id = $1 returning kit_id", [
      userId,
    ]);
    const kitIds = new Set(shirts.rows.map((shirt) => shirt.kit_id));
    for (const kitId of kitIds) {
      // oxlint-disable-next-line no-await-in-loop -- one connection runs one query at a time
      await dropUnusedKit(db, kitId, userId);
    }
    // What the AI read from their photos can hold a player's name they wrote on their own shirt.
    await db.query("update scans set result = null where user_id = $1", [userId]);
    // The log and the invite they used can name them. The change itself stays, without saying who it was about.
    await db.query("update admin_log set details = details - 'label' where target = $1", [`user:${userId}`]);
    const invite = await db.query<{ code: string }>(
      `update invites set note = '' where max_uses = 1 and code = (select invite_code from profiles where user_id = $1)
       returning code`,
      [userId],
    );
    await db.query("update admin_log set details = details - 'label' where target = any($1)", [
      invite.rows.map(({ code }) => `invite:${code}`),
    ]);
    // The profile, follows, likes, lists and sessions go with the user.
    await db.query('delete from neon_auth."user" where id = $1', [userId]);
    await deletePhotos(photos.rows.map(({ id }) => ({ ownerId: userId, id })));
  });
}
