import { DownloadIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { getProfile } from "@/server/profiles";
import { requireViewer } from "@/server/session";
import { DeleteAccount } from "./delete-account";
import { SettingsForm } from "./settings-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("settings"))("title") };
}

export default async function SettingsPage() {
  const viewer = await requireViewer("/settings");
  const [t, nav, locale, profile] = await Promise.all([
    getTranslations("settings"),
    getTranslations("common.nav"),
    getLocale(),
    getProfile(viewer.username, viewer.id),
  ]);
  if (profile === null) {
    notFound();
  }
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-4 sm:px-6">
      <h1 className="font-extrabold text-4xl sm:text-5xl">{t("title")}</h1>
      <Card title={t("profile")}>
        <SettingsForm
          initial={{
            displayName: profile.displayName,
            bio: profile.bio,
            visibility: profile.visibility,
            locale,
          }}
        />
      </Card>
      <Card title={t("export")}>
        <p className="text-muted-foreground">{t("exportBody")}</p>
        <Button
          render={
            <a download href="/api/export">
              <DownloadIcon />
              {t("exportButton")}
            </a>
          }
          variant="outline"
        />
      </Card>
      <Card title={t("delete")}>
        <p className="text-muted-foreground">{t("deleteBody")}</p>
        <DeleteAccount username={viewer.username} />
      </Card>
      <nav aria-label={t("more")} className="flex gap-4 text-muted-foreground text-sm sm:hidden">
        <Link className="underline-offset-4 hover:underline" href="/about">
          {nav("about")}
        </Link>
        <Link className="underline-offset-4 hover:underline" href="/privacy">
          {nav("privacy")}
        </Link>
      </nav>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col items-start gap-4 rounded-xl border bg-card p-4 sm:p-6">
      <h2 className="font-bold text-2xl">{title}</h2>
      {children}
    </section>
  );
}
