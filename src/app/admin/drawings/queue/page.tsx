import { ListChecksIcon, ScaleIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SelectFilter } from "@/components/admin/filters";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { choiceParam } from "@/lib/admin-params";
import { DRAWING_REQUESTS } from "@/lib/drawing";
import { countQueue, drawingQueue } from "@/server/admin/drawing-queue";
import { adminMetadata } from "@/server/admin/guard";
import { requireSuperadmin } from "@/server/session";
import { QueueTable } from "./queue-table";

export const generateMetadata = (): Promise<Metadata> => adminMetadata("drawings");

export default async function QueuePage({ searchParams }: PageProps<"/admin/drawings/queue">) {
  await requireSuperadmin();
  const show = choiceParam(await searchParams, "show", DRAWING_REQUESTS, "open");
  const [t, kits, counts] = await Promise.all([
    getTranslations("admin.drawings.queue"),
    drawingQueue(show),
    countQueue(),
  ]);
  return (
    <>
      <PageHeader description={t("description")} title={t("title")}>
        <Button render={<Link href="/admin/drawings" />} variant="outline">
          <ScaleIcon />
          {t("back")}
        </Button>
      </PageHeader>
      <SelectFilter
        label={t("show")}
        name="show"
        options={DRAWING_REQUESTS.map((value) => ({ value, label: `${t(`states.${value}`)} (${counts[value]})` }))}
      />
      {kits.length === 0 ? (
        <EmptyState description={t("emptyDescription")} icon={ListChecksIcon} title={t("emptyTitle")} />
      ) : (
        <QueueTable
          key={show}
          kits={kits.map(({ lent, ...kit }) => ({ ...kit, lentPhotos: lent.length }))}
          show={show}
        />
      )}
    </>
  );
}
