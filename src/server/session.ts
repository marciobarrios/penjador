import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { Visibility } from "@/lib/domain";
import { currentUser } from "./auth";
import { queryOne } from "./db";

export type Viewer = {
  id: string;
  email: string;
  username: string;
  displayName: string;
  visibility: Visibility;
  isAdmin: boolean;
};
type Session =
  | { status: "signed_out" }
  /** Signed in, but without a profile yet: an invite is needed to create one. */
  | { status: "no_profile"; userId: string; email: string }
  | { status: "suspended" }
  | { status: "member"; viewer: Viewer };

export const getSession = cache(async (): Promise<Session> => {
  const user = await currentUser();
  if (user === null) {
    return { status: "signed_out" };
  }
  const profile = await queryOne<{
    username: string;
    display_name: string;
    visibility: Visibility;
    role: string;
    suspended_at: Date | null;
  }>("select username, display_name, visibility, role, suspended_at from profiles where user_id = $1", [user.id]);
  if (profile === null) {
    return { status: "no_profile", userId: user.id, email: user.email };
  }
  if (profile.suspended_at !== null) {
    return { status: "suspended" };
  }
  return {
    status: "member",
    viewer: {
      id: user.id,
      email: user.email,
      username: profile.username,
      displayName: profile.display_name,
      visibility: profile.visibility,
      isAdmin: profile.role === "admin",
    },
  };
});

/** The signed-in member, or null for visitors. Public pages use this. */
export async function getViewer(): Promise<Viewer | null> {
  const session = await getSession();
  return session.status === "member" ? session.viewer : null;
}

/** For pages only members can open. `next` is where to come back after signing in. */
export async function requireViewer(next = "/"): Promise<Viewer> {
  const session = await getSession();
  switch (session.status) {
    case "member":
      return session.viewer;
    case "no_profile":
      return redirect("/welcome");
    case "suspended":
      return redirect("/suspended");
    case "signed_out":
      return redirect(`/login?next=${encodeURIComponent(next)}`);
  }
}

/** Everyone else gets a 404, not a hint that the page exists. */
export async function requireAdmin(): Promise<Viewer> {
  const viewer = await getViewer();
  return viewer?.isAdmin === true ? viewer : notFound();
}
