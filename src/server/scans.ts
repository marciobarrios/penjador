import "server-only";
import { queryOne, transaction } from "./db";
import type { Suggestion } from "./identify";
import type { Usage } from "./usage";

export const SCANS_PER_DAY = 20;
/** For everyone together: between $4 and $5, more when the web is searched. The free Gateway credit is $5 a month for the whole Vercel team. */
export const SCANS_PER_MONTH = Number(process.env.SCANS_PER_MONTH ?? 1000);

type Taken = { ok: true; id: string } | { ok: false; error: "scan_day_limit" | "scan_month_limit" };

/** Counts a scan before it runs, so that requests at the same time cannot go over a limit. */
export async function takeScan(userId: string, photoId: string): Promise<Taken> {
  return transaction(async (db) => {
    await db.query("select pg_advisory_xact_lock(hashtext('scans'))");
    const { rows } = await db.query<{ own: number; everyone: number }>(
      `select
         count(*) filter (where user_id = $1 and created_at > now() - interval '1 day')::int as own,
         count(*) filter (where created_at >= date_trunc('month', now()))::int as everyone
       from scans
       where status <> 'refunded' and created_at > least(now() - interval '1 day', date_trunc('month', now()))`,
      [userId],
    );
    if ((rows[0]?.own ?? 0) >= SCANS_PER_DAY) {
      return { ok: false, error: "scan_day_limit" };
    }
    if ((rows[0]?.everyone ?? 0) >= SCANS_PER_MONTH) {
      return { ok: false, error: "scan_month_limit" };
    }
    const inserted = await db.query<{ id: string }>(
      "insert into scans (user_id, photo_id) values ($1, $2) returning id",
      [userId, photoId],
    );
    return { ok: true, id: inserted.rows[0].id };
  });
}

export async function finishScan(id: string, usage: Usage, ms: number, suggestion: Suggestion): Promise<void> {
  await queryOne(
    `update scans set status = 'done', model = $2, input_tokens = $3, output_tokens = $4, cost_usd = $5,
       duration_ms = $6, result = $7 where id = $1`,
    [id, usage.model, usage.inputTokens, usage.outputTokens, usage.costUsd, ms, JSON.stringify(suggestion)],
  );
}

/** A scan the model never charged for goes back to the person's quota. */
export async function failScan(id: string, isCharged: boolean): Promise<void> {
  await queryOne("update scans set status = $2 where id = $1", [id, isCharged ? "failed" : "refunded"]);
}
