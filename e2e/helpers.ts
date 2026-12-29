import { createHash } from "node:crypto";
import type { Page } from "@playwright/test";
import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });

export async function sql<T extends pg.QueryResultRow>(text: string, values: Array<unknown> = []): Promise<Array<T>> {
  const { rows } = await pool.query<T>(text, values);
  return rows;
}

/** An address nobody receives mail at. */
export const newEmail = () => `e2e-${crypto.randomUUID().slice(0, 8)}@example.com`;

const CODE = "123456";

/**
 * Signs in through the form. Neon Auth only keeps a hash of the code it mails,
 * so the one of this test account is replaced by a known one.
 */
export async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('button[type="submit"]').click();
  await page.locator('input[name="code"]').waitFor();
  const hash = createHash("sha256").update(CODE).digest("base64url");
  await sql("update neon_auth.verification set value = $2 where identifier = 'sign-in-otp-' || $1", [
    email,
    `${hash}:0`,
  ]);
  await page.locator('input[name="code"]').fill(CODE);
}

export type Member = { id: string; username: string };

/** Signs in as someone new who already has a profile. */
export async function signInAsMember(page: Page, displayName = "Marta Puig"): Promise<Member> {
  const email = newEmail();
  const username = email.slice(0, 12).replace("-", "_");
  await signIn(page, email);
  await page.waitForURL("**/welcome**");
  const [member] = await sql<{ id: string }>(
    `insert into profiles (user_id, username, display_name, locale)
     select id, $2, $3, 'en' from neon_auth."user" where email = $1 returning user_id as id`,
    [email, username, displayName],
  );
  if (member === undefined) {
    throw new Error("The account was not created");
  }
  return { id: member.id, username };
}

export async function addClub(name: string): Promise<{ id: number; name: string; slug: string }> {
  const slug = `e2e-${crypto.randomUUID().slice(0, 8)}`;
  const [club] = await sql<{ id: number }>(
    "insert into clubs (slug, name, country, search) values ($1, $2, 'ES', lower($2)) returning id",
    [slug, name],
  );
  if (club === undefined) {
    throw new Error("The club was not created");
  }
  return { id: club.id, name, slug };
}
