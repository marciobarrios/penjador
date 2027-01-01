/**
 * Loads db/seed only when the catalogue is empty. The copy of production already
 * has clubs; scripts/seed.ts rewrites kit periods, so it must not run on that copy.
 *
 * Run: bun --env-file=.env.local scripts/seed-if-needed.ts
 */
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
let clubs = 0;
try {
  const { rows } = await client.query<{ n: number }>("select count(*)::int as n from clubs");
  clubs = rows[0]?.n ?? 0;
} finally {
  await client.end();
}

if (clubs > 0) {
  console.log("Catalogue already present; seed skipped");
} else {
  console.log("Catalogue is empty; loading db/seed");
  const proc = Bun.spawn(["bun", "--env-file=.env.local", "scripts/seed.ts"], {
    stdout: "inherit",
    stderr: "inherit",
  });
  const code = await proc.exited;
  if (code !== 0) {
    process.exit(code);
  }
}
