import { closeSql, sql } from "./helpers";

/** Removes what the tests left in the database. A few tiny photos stay in the bucket. */
export default async function cleanUp(): Promise<void> {
  // These only lose their person when an account goes, so they are removed first.
  await sql(`delete from reports where reporter_id in (
    select id from neon_auth."user" where email like 'e2e-%@example.com')`);
  await sql(`delete from scans where user_id in (
    select id from neon_auth."user" where email like 'e2e-%@example.com')`);
  await sql(`delete from admin_log where admin_id in (
    select id from neon_auth."user" where email like 'e2e-%@example.com')
    or target in (select 'invite:' || code from invites where note = 'e2e')`);
  await sql(`delete from shirts where owner_id in (
    select id from neon_auth."user" where email like 'e2e-%@example.com')`);
  await sql(`delete from neon_auth."user" where email like 'e2e-%@example.com'`);
  await sql("delete from admin_log where target like 'drawing:e2e-%'");
  await sql("delete from drawings where id like 'e2e-%'");
  await sql("delete from kits where club_id in (select id from clubs where slug like 'e2e-%')");
  await sql("delete from clubs where slug like 'e2e-%'");
  await sql("delete from invites where note = 'e2e'");
}

if (import.meta.main) {
  try {
    await cleanUp();
  } finally {
    await closeSql();
  }
}
