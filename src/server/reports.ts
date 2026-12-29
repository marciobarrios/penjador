import "server-only";
import type { ReportTarget } from "@/lib/domain";
import type { ReportReason } from "@/lib/report";
import { VISIBLE_KIT } from "./catalog";
import { queryOne, transaction } from "./db";
import { VISIBLE_LIST } from "./lists";
import { VISIBLE_SHIRT } from "./shirts";
import { publicProfile } from "./visibility";

export const REPORTS_PER_DAY = 10;

/** Each asks whether the viewer ($1) can see the thing with id $2: nobody reports what they cannot see. */
const EXISTS: Record<ReportTarget, string> = {
  shirt: `select 1 from shirts s join profiles p on p.user_id = s.owner_id where s.id = $2::uuid and ${VISIBLE_SHIRT}`,
  profile: `select 1 from profiles p where p.user_id = $2::uuid and (p.user_id = $1 or ${publicProfile("p")})`,
  list: `select 1 from lists l join profiles o on o.user_id = l.owner_id where l.id = $2::uuid and ${VISIBLE_LIST}`,
  kit: `select 1 from kits k where k.id = $2::int and ${VISIBLE_KIT}`,
};

export async function fileReport(
  reporterId: string,
  report: { type: ReportTarget; id: string; reason: ReportReason; note: string },
): Promise<"filed" | "not_found" | "too_many"> {
  const { type, id, reason, note } = report;
  if ((await queryOne(EXISTS[type], [reporterId, id])) === null) {
    return "not_found";
  }
  return transaction(async (db) => {
    // One at a time for each person, or requests at once would all see the same count.
    await db.query("select pg_advisory_xact_lock(hashtext('report:' || $1))", [reporterId]);
    const { rows } = await db.query<{ today: number; is_open: boolean | null }>(
      `select
         count(*) filter (where created_at > now() - interval '1 day')::int as today,
         bool_or(target_type = $2 and target_id = $3 and reason = $4 and resolved_at is null) as is_open
       from reports where reporter_id = $1`,
      [reporterId, type, id, reason],
    );
    // Saying the same thing twice adds nothing.
    if (rows[0]?.is_open === true) {
      return "filed";
    }
    if ((rows[0]?.today ?? 0) >= REPORTS_PER_DAY) {
      return "too_many";
    }
    await db.query(
      "insert into reports (reporter_id, target_type, target_id, reason, note) values ($1, $2, $3, $4, $5)",
      [reporterId, type, id, reason, note],
    );
    return "filed";
  });
}
