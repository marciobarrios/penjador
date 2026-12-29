// Applies db/migrations/*.sql in order, once each: bun --env-file=.env.local scripts/migrate.ts
import { readdir } from "node:fs/promises";
import pg from "pg";

const folder = new URL("../db/migrations/", import.meta.url);
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query(
    "create table if not exists migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const { rows } = await client.query<{ name: string }>("select name from migrations");
  const applied = new Set(rows.map((row) => row.name));
  const files = (await readdir(folder)).filter((name) => name.endsWith(".sql")).toSorted();
  for (const name of files) {
    if (applied.has(name)) {
      continue;
    }
    await client.query("begin");
    await client.query(await Bun.file(new URL(name, folder)).text());
    await client.query("insert into migrations (name) values ($1)", [name]);
    await client.query("commit");
    console.log("applied", name);
  }
} finally {
  await client.end();
}
