import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/server/auth";

const SESSION_COOKIE = "__Secure-neon-auth.session_token";

/**
 * Renews the session here because Server Components cannot write cookies: without this,
 * the page that happens to load when a renewal is due would fail.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  if (request.cookies.has(SESSION_COOKIE)) {
    try {
      await auth().getSession();
    } catch (error) {
      // The page asks again, and shows the error if there is still one.
      console.error("The session could not be renewed", error);
    }
  }
  return NextResponse.next();
}

export const config = {
  // Photos are many per page, and route handlers can write cookies themselves.
  matcher: ["/((?!api/|_next/|.*[.](?:png|svg|ico|txt|xml|webmanifest)$).*)"],
};
