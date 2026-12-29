import "server-only";
import { createNeonAuth } from "@neon/auth/next/server";

interface Answer<T> {
  data: T | null;
  error: { status: number; message?: string; code?: string } | null;
}
export interface AuthUser {
  id: string;
  email: string;
}

/** The part of Neon Auth used here. The package runs the email code calls but does not type them all. */
interface Auth {
  getSession(): Promise<Answer<{ user: AuthUser }>>;
  signOut(): Promise<Answer<unknown>>;
  emailOtp: { sendVerificationOtp(input: { email: string; type: "sign-in" }): Promise<Answer<unknown>> };
  signIn: { emailOtp(input: { email: string; otp: string }): Promise<Answer<{ user: AuthUser }>> };
}

let instance: Auth | undefined;

/** Created on first use, so the app also builds without a backend. */
export function auth(): Auth {
  if (instance === undefined) {
    const { NEON_AUTH_BASE_URL: baseUrl, NEON_AUTH_COOKIE_SECRET: secret } = process.env;
    if (baseUrl === undefined || secret === undefined) {
      throw new Error("NEON_AUTH_BASE_URL and NEON_AUTH_COOKIE_SECRET are not set");
    }
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion, quality/no-chained-type-assertions -- see Auth above
    instance = createNeonAuth({ baseUrl, cookies: { secret } }) as unknown as Auth;
  }
  return instance;
}

/** Throws when Neon Auth does not answer: that is not the same as being signed out. */
export async function currentUser(): Promise<AuthUser | null> {
  const { data, error } = await auth().getSession();
  if (error !== null && error.status >= 500) {
    throw new Error(`Neon Auth: ${error.status} ${error.message ?? ""}`);
  }
  return data === null ? null : { id: data.user.id, email: data.user.email };
}
