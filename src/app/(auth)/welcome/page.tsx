import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { safePath } from "@/lib/safe-path";
import { getSession } from "@/server/session";
import { WelcomeForm } from "./welcome-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("auth.welcome"))("title") };
}

/** Invite links point here with their code: /welcome?invite=ABCD. */
export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  const { invite: rawInvite, next: rawNext } = await searchParams;
  const invite = typeof rawInvite === "string" ? rawInvite.slice(0, 40) : "";
  // Coming from sign-in, the invite travels inside `next`.
  const next = safePath(typeof rawNext === "string" ? rawNext : "/");
  const nested = new URL(next, "http://app.invalid");
  const isNested = nested.pathname === "/welcome";
  const session = await getSession();
  if (session.status === "signed_out") {
    const back = invite === "" ? "/" : `/welcome?invite=${encodeURIComponent(invite)}`;
    redirect(`/login?next=${encodeURIComponent(back)}`);
  }
  if (session.status !== "no_profile") {
    redirect(session.status === "suspended" ? "/suspended" : "/");
  }
  return (
    <WelcomeForm
      email={session.email}
      invite={isNested ? (nested.searchParams.get("invite") ?? "") : invite}
      next={isNested ? "/" : next}
    />
  );
}
