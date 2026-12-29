import { sql } from "./helpers";

/** Removes what the tests left in the database. A few tiny photos stay in the dev bucket. */
export default async function cleanUp(): Promise<void> {
  await sql(`delete from shirts where owner_id in (
    select id from neon_auth."user" where email like 'e2e-%@example.com')`);
  await sql(`delete from neon_auth."user" where email like 'e2e-%@example.com'`);
  await sql("delete from kits where club_id in (select id from clubs where slug like 'e2e-%')");
  await sql("delete from clubs where slug like 'e2e-%'");
  await sql("delete from invites where note = 'e2e'");
}
