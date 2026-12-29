// Creates a one-time admin invite, for the very first admin: bun --env-file=.env.local scripts/create-invite.ts [note]
import pg from "pg";
import { newInviteCode } from "../src/lib/invite-code";

const note = process.argv.slice(2).join(" ").slice(0, 120) || "First admin";
const code = newInviteCode();
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("begin");
  await client.query(
    `insert into invites (code, note, role, max_uses, expires_at)
     values ($1, $2, 'admin', 1, now() + interval '7 days')`,
    [code, note],
  );
  // Nobody is signed in here: the log shows it as done from the command line.
  await client.query("insert into admin_log (action, target, details) values ('invite_create', $1, $2)", [
    `invite:${code}`,
    JSON.stringify({ label: note, role: "admin" }),
  ]);
  await client.query("commit");
} finally {
  await client.end();
}
console.log(`Admin invite, for one use during 7 days: ${code}`);
console.log(`Open /welcome?invite=${code} on the site.`);
