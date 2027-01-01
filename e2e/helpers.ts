import { createHash } from "node:crypto";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import pg from "pg";
import { clubSearch } from "../src/lib/normalize";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });

export async function sql<T extends pg.QueryResultRow>(text: string, values: Array<unknown> = []): Promise<Array<T>> {
  const { rows } = await pool.query<T>(text, values);
  return rows;
}

/** Closes the pool so a command-line clean-up can exit. */
export async function closeSql(): Promise<void> {
  await pool.end();
}

/** An address nobody receives mail at. */
export const newEmail = () => `e2e-${crypto.randomUUID().slice(0, 8)}@example.com`;

const CODE = "123456";

/** Neon Auth only keeps a hash of the code it mails, so the one of this test account is replaced by a known one. */
export async function setCode(email: string): Promise<void> {
  const hash = createHash("sha256").update(CODE).digest("base64url");
  await sql("update neon_auth.verification set value = $2 where identifier = 'sign-in-otp-' || $1", [
    email,
    `${hash}:0`,
  ]);
}

/** Neon Auth only sends so many codes a minute, for all the tests together: when it refuses, asks again later. */
export async function askForCode(page: Page): Promise<void> {
  const code = page.locator('input[name="code"]');
  // After a code is sent the form swaps to a disabled Sign in button, so retries must not click that.
  const send = page
    .locator("form")
    .filter({ has: page.locator('input[name="email"]') })
    .locator('button[type="submit"]');
  await expect(async () => {
    if (await code.isVisible()) {
      return;
    }
    await send.click();
    await expect(code).toBeVisible();
  }).toPass({ intervals: [5000], timeout: 60_000 });
}

/** Signs in through the form. */
export async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await askForCode(page);
  await setCode(email);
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
    "insert into clubs (slug, name, country, search) values ($1, $2, 'ES', $3) returning id",
    [slug, name, clubSearch(name, [])],
  );
  if (club === undefined) {
    throw new Error("The club was not created");
  }
  return { id: club.id, name, slug };
}
