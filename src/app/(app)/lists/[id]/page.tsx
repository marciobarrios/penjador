import { LockIcon, ShirtIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { EmptyState } from "@/components/app/empty-state";
import { DeleteListButton, RemoveFromList } from "@/components/lists/list-actions";
import { ListFormDialog } from "@/components/lists/list-form-dialog";
import { ShirtGrid } from "@/components/shirt/shirt-grid";
import { ReportDialog } from "@/components/social/report-dialog";
import { ShareButton } from "@/components/social/share-button";
import { Button } from "@/components/ui/button";
import { getList, listShirts } from "@/server/lists";
import { getViewer } from "@/server/session";

async function load(params: Promise<{ id: string }>) {
  const { id } = await params;
  const viewer = await getViewer();
  const list = z.uuid().safeParse(id).success ? await getList(id, viewer?.id ?? null) : null;
  return list === null ? notFound() : { list, viewer };
}

export async function generateMetadata({ params }: PageProps<"/lists/[id]">): Promise<Metadata> {
  const { list } = await load(params);
  const description = list.description === "" ? undefined : list.description;
  return { title: list.title, description, openGraph: { title: list.title, description } };
}

export default async function ListPage({ params }: PageProps<"/lists/[id]">) {
  const { list, viewer } = await load(params);
  const [t, shirts] = await Promise.all([getTranslations("social.lists"), listShirts(list.id, viewer?.id ?? null)]);
  const isOwn = viewer?.id === list.ownerId;
  const path = `/lists/${list.id}`;
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 pt-4 sm:px-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="break-words font-extrabold text-4xl sm:text-5xl">{list.title}</h1>
          <p className="flex flex-wrap items-center gap-x-2 text-muted-foreground">
            <span>
              {t.rich("by", {
                name: list.owner.displayName,
                link: (chunks) => (
                  <Link
                    className="font-medium text-foreground underline-offset-4 hover:underline"
                    href={`/@${list.owner.username}`}
                  >
                    {chunks}
                  </Link>
                ),
              })}
            </span>
            <span>· {t("count", { count: shirts.length })}</span>
            {list.visibility === "private" && (
              <span className="inline-flex items-center gap-1">
                · <LockIcon aria-hidden="true" className="size-3.5" /> {t("private")}
              </span>
            )}
          </p>
          {list.description !== "" && <p className="max-w-prose whitespace-pre-line">{list.description}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {isOwn && (
            <ListFormDialog
              list={{
                id: list.id,
                title: list.title,
                description: list.description,
                visibility: list.visibility,
                isHidden: list.isHidden,
              }}
            />
          )}
          {list.visibility === "public" && <ShareButton path={path} title={list.title} />}
          {isOwn ? <DeleteListButton id={list.id} /> : <ReportDialog id={list.id} path={path} type="list" />}
        </div>
      </header>
      {shirts.length === 0 ? (
        <EmptyState description={isOwn ? t("emptyOwn") : t("emptyOther")} icon={ShirtIcon} title={t("emptyTitle")}>
          {isOwn && (
            <Button render={<Link href="/explore" />} variant="outline">
              {t("explore")}
            </Button>
          )}
        </EmptyState>
      ) : (
        <ShirtGrid
          action={
            isOwn ? (shirt) => <RemoveFromList listId={list.id} name={shirt.club.name} shirtId={shirt.id} /> : undefined
          }
          shirts={shirts}
          showOwner
        />
      )}
    </div>
  );
}
