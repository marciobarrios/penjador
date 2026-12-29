import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { safePath } from "@/lib/safe-path";
import { getSession } from "@/server/session";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("auth.login"))("title") };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next: raw } = await searchParams;
  const next = safePath(typeof raw === "string" ? raw : "/");
  const session = await getSession();
  if (session.status !== "signed_out") {
    redirect(session.status === "member" ? next : `/welcome?next=${encodeURIComponent(next)}`);
  }
  return <LoginForm next={next} />;
}
