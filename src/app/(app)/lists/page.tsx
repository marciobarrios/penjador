import { ListIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/app/empty-state";
import { ListCards } from "@/components/lists/list-cards";
import { ListFormDialog } from "@/components/lists/list-form-dialog";
import { Button } from "@/components/ui/button";
import { loginHref } from "@/lib/login";
import { listsOf, recentLists } from "@/server/lists";
import { getViewer } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("social.lists"))("title") };
}

export default async function ListsPage() {
  const viewer = await getViewer();
  const [t, common, mine, recent] = await Promise.all([
    getTranslations("social.lists"),
    getTranslations("common.nav"),
    viewer === null ? [] : listsOf(viewer.id, viewer.id),
    recentLists(viewer?.id ?? null),
  ]);
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 pt-4 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-extrabold text-4xl sm:text-5xl">{t("title")}</h1>
          <p className="max-w-prose text-muted-foreground">{t("description")}</p>
        </div>
        {viewer === null ? (
          <Button render={<Link href={loginHref("/lists")} />} variant="outline">
            {common("signIn")}
          </Button>
        ) : (
          <ListFormDialog />
        )}
      </header>
      {viewer !== null && (
        <section className="flex flex-col gap-4">
          <h2 className="font-bold text-2xl">{t("mine")}</h2>
          {mine.length === 0 ? (
            <EmptyState description={t("noneMineBody")} icon={ListIcon} title={t("noneMineTitle")} />
          ) : (
            <ListCards lists={mine} />
          )}
        </section>
      )}
      <section className="flex flex-col gap-4">
        <h2 className="font-bold text-2xl">{t("recent")}</h2>
        {recent.length === 0 ? (
          <p className="text-muted-foreground">{t("noneRecent")}</p>
        ) : (
          <ListCards lists={recent} showOwner />
        )}
      </section>
    </div>
  );
}
