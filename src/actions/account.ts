"use server";

import { createHmac } from "node:crypto";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { isLocale, localeCookie } from "@/i18n/config";
import { done, fail } from "@/lib/result";
import type { Result } from "@/lib/result";
import { safePath } from "@/lib/safe-path";
import { auth } from "@/server/auth";
import { brokenConstraint, query, transaction } from "@/server/db";
import { getSession, getViewer } from "@/server/session";

const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(200));
const MAX_PER_EMAIL_HOUR = 5;
const MAX_PER_NETWORK_DAY = 30;

function hash(text: string): string {
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;
  if (secret === undefined) {
    throw new Error("NEON_AUTH_COOKIE_SECRET is not set");
  }
  return createHmac("sha256", secret).update(text).digest("base64url");
}

async function clientNetwork(): Promise<string> {
  const ip = (await headers()).get("x-real-ip") ?? "local";
  // One home has a whole IPv6 /64.
  return ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
}

/** Sends a sign-in code. Neon Auth creates the account when the code is used. */
export async function sendCode(input: string): Promise<Result> {
  const email = emailSchema.safeParse(input);
  if (!email.success) {
    return fail("invalid");
  }
  const [who, where] = [hash(`email:${email.data}`), hash(`ip:${await clientNetwork()}`)];
  const isAllowed = await transaction(async (db) => {
    // One at a time, or requests at once would all see the same count.
    await db.query("select pg_advisory_xact_lock(hashtext('sign_in_requests'))");
    await db.query("delete from sign_in_requests where created_at < now() - interval '1 day'");
    const { rowCount } = await db.query(
      `insert into sign_in_requests (email, ip) select $1, $2
       where (select count(*) from sign_in_requests where email = $1 and created_at > now() - interval '1 hour') < $3
         and (select count(*) from sign_in_requests where ip = $2) < $4`,
      [who, where, MAX_PER_EMAIL_HOUR, MAX_PER_NETWORK_DAY],
    );
    return rowCount === 1;
  });
  if (!isAllowed) {
    return fail("too_many_attempts");
  }
  const { error } = await auth().emailOtp.sendVerificationOtp({ email: email.data, type: "sign-in" });
  if (error !== null) {
    console.error("Sign-in code failed", error.status, error.code);
    return fail(error.status === 429 ? "too_many_attempts" : "unexpected");
  }
  return done;
}

export async function signIn(emailInput: string, code: string, next: string): Promise<Result> {
  const email = emailSchema.safeParse(emailInput);
  if (!email.success || !/^\d{6}$/.test(code)) {
    return fail("bad_code");
  }
  const { data, error } = await auth().signIn.emailOtp({ email: email.data, otp: code });
  if (data === null) {
    if (error !== null && error.status >= 500) {
      console.error("Sign-in failed", error.status, error.code);
      return fail("unexpected");
    }
    return fail(error?.status === 429 ? "too_many_attempts" : "bad_code");
  }
  const [profile] = await query<{ locale: string }>("select locale from profiles where user_id = $1", [data.user.id]);
  if (profile === undefined) {
    redirect(`/welcome?next=${encodeURIComponent(safePath(next))}`);
  }
  await writeLocaleCookie(profile.locale);
  redirect(safePath(next));
}

export async function signOut(): Promise<void> {
  await auth().signOut();
  redirect("/");
}

const profileSchema = z.object({
  invite: z.string().trim().toUpperCase().min(4).max(40),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9_]{2,23}$/),
  displayName: z.string().trim().min(1).max(50),
});

/** Names that would look like the app itself speaking. */
const RESERVED = new Set(["admin", "penjador", "support", "suport", "soporte", "moderator", "official", "api", "root"]);

/** Spends an invite and creates the profile that turns a signed-in person into a member. */
export async function createProfile(input: z.input<typeof profileSchema>, next: string): Promise<Result> {
  const session = await getSession();
  if (session.status !== "no_profile") {
    return fail(session.status === "signed_out" ? "signed_out" : "forbidden");
  }
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) {
    return fail("invalid");
  }
  const { invite, username, displayName } = parsed.data;
  if (RESERVED.has(username)) {
    return fail("username_taken");
  }
  const locale = await getLocale();
  try {
    const isCreated = await transaction(async (db) => {
      const { rows } = await db.query<{ role: string }>(
        `update invites set uses = uses + 1
         where code = $1 and uses < max_uses and revoked_at is null and (expires_at is null or expires_at > now())
         returning role`,
        [invite],
      );
      const [used] = rows;
      if (used === undefined) {
        return false;
      }
      await db.query(
        `insert into profiles (user_id, username, display_name, locale, role, invite_code) values ($1, $2, $3, $4, $5, $6)`,
        [session.userId, username, displayName, locale, used.role, invite],
      );
      return true;
    });
    if (!isCreated) {
      return fail("invite_invalid");
    }
  } catch (error) {
    if (brokenConstraint(error) === "profiles_username_key") {
      return fail("username_taken");
    }
    throw error;
  }
  redirect(safePath(next));
}

async function writeLocaleCookie(locale: string): Promise<void> {
  (await cookies()).set(localeCookie, locale, { path: "/", maxAge: 31_536_000, sameSite: "lax", httpOnly: true });
}

export async function setLocale(locale: string): Promise<void> {
  if (!isLocale(locale)) {
    return;
  }
  await writeLocaleCookie(locale);
  const viewer = await getViewer();
  if (viewer !== null) {
    await query("update profiles set locale = $2 where user_id = $1", [viewer.id, locale]);
  }
  revalidatePath("/", "layout");
}
