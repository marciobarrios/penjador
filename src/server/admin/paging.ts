import "server-only";
import type { QueryResultRow } from "pg";
import { query } from "../db";

const PAGE_SIZE = 50;

export type Page<T> = { rows: Array<T>; page: number; pages: number; total: number };

/** `sql` is a whole select with its order and without a limit. A page past the end comes back empty. */
export async function paged<T extends QueryResultRow>(
  sql: string,
  values: Array<unknown>,
  page: number,
): Promise<Page<T>> {
  const rows = await query<T & { total: number }>(
    `select *, count(*) over ()::int as total from (${sql}) as listed
     limit ${PAGE_SIZE} offset $${values.length + 1}`,
    [...values, (page - 1) * PAGE_SIZE],
  );
  const total = rows[0]?.total ?? 0;
  return { rows, page, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}
