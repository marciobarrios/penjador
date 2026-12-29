import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import type { PoolClient, QueryResultRow } from "pg";

let pool: Pool | undefined;

function database(): Pool {
  if (pool === undefined) {
    const connection = process.env.DATABASE_URL;
    if (connection === undefined) {
      throw new Error("DATABASE_URL is not set");
    }
    // pg warns that "require" will stop checking certificates in its next version. This is what it does today.
    pool = new Pool({ connectionString: connection.replace("sslmode=require", "sslmode=verify-full"), max: 5 });
    attachDatabasePool(pool);
  }
  return pool;
}

export type Db = Pick<PoolClient, "query">;

export async function query<T extends QueryResultRow>(text: string, values: Array<unknown> = []): Promise<Array<T>> {
  const { rows } = await database().query<T>(text, values);
  return rows;
}

export async function queryOne<T extends QueryResultRow>(text: string, values: Array<unknown> = []): Promise<T | null> {
  const [row] = await query<T>(text, values);
  return row ?? null;
}

export async function transaction<T>(work: (db: Db) => Promise<T>): Promise<T> {
  const client = await database().connect();
  let broken: Error | undefined;
  try {
    await client.query("begin");
    const result = await work(client);
    await client.query("commit");
    return result;
  } catch (error) {
    try {
      await client.query("rollback");
    } catch (rollbackError) {
      broken = rollbackError instanceof Error ? rollbackError : new Error(String(rollbackError));
    }
    throw error;
  } finally {
    client.release(broken);
  }
}

/** The name of the constraint a query broke, to turn it into a message. */
export function brokenConstraint(error: unknown): string | null {
  return error instanceof Error && "constraint" in error && typeof error.constraint === "string"
    ? error.constraint
    : null;
}
