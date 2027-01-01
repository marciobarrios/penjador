import { ImageOffIcon, ListChecksIcon, ScaleIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { DrawingStatusBadge } from "@/components/admin/drawing-status";
import { SelectFilter } from "@/components/admin/filters";
import { Pager } from "@/components/admin/pager";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { choiceParam, pageParam } from "@/lib/admin-params";
import { DRAWING_FILTERS, drawingUrl, photoFile, pictureFile } from "@/lib/drawing";
import { countDrawings, firstPendingDrawing, listDrawings } from "@/server/admin/drawings";
import { adminMetadata } from "@/server/admin/guard";
import { requireSuperadmin } from "@/server/session";

export const generateMetadata = (): Promise<Metadata> => adminMetadata("drawings");

export default async function DrawingsPage({ searchParams }: PageProps<"/admin/drawings">) {
  await requireSuperadmin();
  const params = await searchParams;
  const status = choiceParam(params, "status", DRAWING_FILTERS, "all");
  const [t, kinds, list, counts, first] = await Promise.all([
    getTranslations("admin.drawings"),
    getTranslations("common.kind"),
    listDrawings(status, pageParam(params)),
    countDrawings(),
    firstPendingDrawing(),
  ]);
  const total = counts.pending + counts.changes + counts.approved;
  return (
    <>
      <PageHeader description={t("description")} title={t("title")}>
        <Button render={<Link href="/admin/drawings/queue" />} variant="outline">
          <ListChecksIcon />
          {t("queue.open")}
        </Button>
        {first !== null && (
          <Button render={<Link href={`/admin/drawings/${first}`} />}>
            <ScaleIcon />
            {t("start")}
          </Button>
        )}
      </PageHeader>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <SelectFilter
          label={t("filter")}
          name="status"
          options={DRAWING_FILTERS.map((value) => ({
            value,
            label: value === "all" ? t("all") : `${t(`status.${value}`)} (${counts[value]})`,
          }))}
        />
        <p className="text-muted-foreground tabular-nums">
          {t("progress", { approved: counts.approved, total })}
          {total > 0 && counts.pending === 0 && ` · ${t("nothingPending")}`}
        </p>
      </div>
      {list.rows.length === 0 ? (
        <EmptyState description={t("emptyDescription")} icon={ScaleIcon} title={t("emptyTitle")} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.rows.map((drawing) => {
            const [photo] = drawing.photos;
            return (
              <li key={drawing.id}>
                <Link
                  className="flex h-full flex-col gap-3 rounded-xl border bg-card p-3 outline-none hover:border-foreground/32 focus-visible:ring-2 focus-visible:ring-ring"
                  href={`/admin/drawings/${drawing.id}`}
                >
                  <span className="grid grid-cols-2 gap-2">
                    {photo === undefined ? (
                      <span className="flex aspect-square items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        <ImageOffIcon aria-label={t("noPhoto")} className="size-6" role="img" />
                      </span>
                    ) : (
                      // oxlint-disable-next-line nextjs/no-img-element -- private, and stored in this size already
                      <img
                        alt={t("real")}
                        className="aspect-square w-full rounded-lg bg-muted object-contain"
                        height={400}
                        loading="lazy"
                        src={drawingUrl(photoFile(drawing.id, photo, true))}
                        width={400}
                      />
                    )}
                    {/* oxlint-disable-next-line nextjs/no-img-element -- private, and stored in this size already */}
                    <img
                      alt={t("photo")}
                      className="aspect-square w-full object-contain"
                      height={400}
                      loading="lazy"
                      src={drawingUrl(pictureFile(drawing.id, drawing.version, "photo", true))}
                      width={400}
                    />
                  </span>
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{drawing.team}</span>
                      <span className="text-muted-foreground text-sm">
                        {drawing.season} · {kinds(drawing.kind)}
                      </span>
                    </span>
                    <DrawingStatusBadge isAutomatic={drawing.isAutomatic} status={drawing.status} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Pager {...list} params={params} path="/admin/drawings" />
    </>
  );
}
