"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { setLocale } from "@/actions/account";
import { locales } from "@/i18n/config";
import { VISIBILITIES } from "@/lib/domain";
import { done, fail } from "@/lib/result";
import type { Result } from "@/lib/result";
import { eraseAccount } from "@/server/account";
import { auth } from "@/server/auth";
import { query } from "@/server/db";
import { forgetCachedPhotos, ownerTag } from "@/server/photos";
import { getAccount, getViewer } from "@/server/session";

const settingsSchema = z.object({
  displayName: z.string().trim().min(1).max(50),
  bio: z.string().trim().max(280),
  visibility: z.enum(VISIBILITIES),
  locale: z.enum(locales),
});
export type SettingsInput = z.input<typeof settingsSchema>;

export async function saveSettings(input: SettingsInput): Promise<Result> {
  const viewer = await getViewer();
  if (viewer === null) {
    return fail("signed_out");
  }
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) {
    return fail("invalid");
  }
  const { displayName, bio, visibility, locale } = parsed.data;
  await query("update profiles set display_name = $2, bio = $3, visibility = $4 where user_id = $1", [
    viewer.id,
    displayName,
    bio,
    visibility,
  ]);
  if (visibility === "private") {
    await forgetCachedPhotos(ownerTag(viewer.id));
  }
  await setLocale(locale);
  revalidatePath("/", "layout");
  return done;
}

/** The person types their username, so that nobody deletes an account by accident. Suspended people can too. */
export async function deleteAccount(confirmation: string): Promise<Result> {
  const account = await getAccount();
  if (account === null) {
    return fail("signed_out");
  }
  if (z.string().safeParse(confirmation).data?.trim().toLowerCase().replace(/^@/, "") !== account.username) {
    return fail("invalid");
  }
  await eraseAccount(account.id);
  await forgetCachedPhotos(ownerTag(account.id));
  try {
    await auth().signOut();
  } catch (error) {
    // The session is already gone with the account. The cookies are removed below.
    console.error("Sign-out after deleting an account failed", error);
  }
  const store = await cookies();
  for (const { name } of store.getAll()) {
    if (name.includes("neon-auth")) {
      // A cookie with the __Secure- prefix is only replaced by another that is also secure.
      store.set(name, "", { path: "/", maxAge: 0, secure: true, httpOnly: true, sameSite: "lax" });
    }
  }
  redirect("/");
}
