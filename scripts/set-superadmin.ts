// Makes a person superadmin, or an admin again with --undo. Only from here, never from the web:
// bun --env-file=.env.local scripts/set-superadmin.ts <username> [--undo]
import pg from "pg";

const [username, option] = process.argv.slice(2);
if (username === undefined) {
  throw new Error("Whose? Give the username");
}
const role = option === "--undo" ? "admin" : "superadmin";
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("begin");
  const { rows } = await client.query<{ user_id: string }>(
    "update profiles set role = $2 where username = $1 and suspended_at is null returning user_id",
    [username.toLowerCase().replace(/^@/, ""), role],
  );
  const [person] = rows;
  if (person === undefined) {
    throw new Error("There is nobody active with that username");
  }
  await client.query("insert into admin_log (action, target, details) values ('user_role', $1, $2)", [
    `user:${person.user_id}`,
    JSON.stringify({ label: `@${username}`, role }),
  ]);
  await client.query("commit");
  console.log(`Now ${role}`);
} finally {
  await client.end();
}
