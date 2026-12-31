import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { DrawingStatusBadge } from "@/components/admin/drawing-status";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { DRAWING_TECHNIQUES, drawingUrl, photoFile, pictureFile } from "@/lib/drawing";
import { getDrawing } from "@/server/admin/drawings";
import { adminMetadata } from "@/server/admin/guard";
import { requireSuperadmin } from "@/server/session";
import { DecisionBar } from "./decision-bar";
import { RealPhotos, ZoomPicture } from "./pictures";

export const generateMetadata = (): Promise<Metadata> => adminMetadata("drawings");

export default async function DrawingPage({ params }: PageProps<"/admin/drawings/[id]">) {
  await requireSuperadmin();
  const drawing = await getDrawing((await params).id);
  if (drawing === null) {
    notFound();
  }
  const [t, kinds, format] = await Promise.all([
    getTranslations("admin.drawings"),
    getTranslations("common.kind"),
    getFormatter(),
  ]);
  const { id, version, status, comment, decidedAt } = drawing;
  const neighbours = [
    { key: "previous", to: drawing.previous, icon: <ArrowLeftIcon /> },
    { key: "next", to: drawing.next, icon: <ArrowRightIcon /> },
  ] as const;
  return (
    <>
      <PageHeader
        description={
          <span className="flex flex-wrap items-center gap-2">
            {drawing.season} · {kinds(drawing.kind)}
            <DrawingStatusBadge isAutomatic={drawing.isAutomatic} status={status} />
            {decidedAt !== null && t("decidedOn", { date: format.dateTime(decidedAt, { dateStyle: "medium" }) })}
          </span>
        }
        title={drawing.team}
      >
        <Button render={<Link href="/admin/drawings" />} variant="ghost">
          {t("backToList")}
        </Button>
        {neighbours.map(({ key, to, icon }) => (
          <Button
            aria-label={t(key)}
            disabled={to === null}
            key={key}
            render={to === null ? undefined : <Link href={`/admin/drawings/${to}`} />}
            size="icon"
            variant="outline"
          >
            {icon}
          </Button>
        ))}
      </PageHeader>
      {/* The key puts the zoom and the chosen photo back to the start for every shirt. */}
      <div className="grid items-start gap-4 lg:grid-cols-3" key={`${id}-${version}`}>
        <RealPhotos
          photos={drawing.photos.map((photo) => ({
            src: drawingUrl(photoFile(id, photo)),
            small: drawingUrl(photoFile(id, photo, true)),
            page: photo.page ?? null,
            label: photo.label ?? null,
          }))}
        />
        {DRAWING_TECHNIQUES.map((technique) => (
          <ZoomPicture key={technique} label={t(technique)} src={drawingUrl(pictureFile(id, version, technique))} />
        ))}
      </div>
      <DecisionBar
        comment={comment}
        id={id}
        key={`decide-${id}-${version}-${status}`}
        nextPending={drawing.nextPending}
        status={status}
        version={version}
      />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="flex flex-col gap-2">
          <h2 className="font-extrabold text-2xl">{t("notes")}</h2>
          {drawing.notes.length === 0 ? (
            <p className="text-muted-foreground">{t("noNotes")}</p>
          ) : (
            // The studio writes its notes in English only.
            <ul className="flex max-w-prose list-disc flex-col gap-1 pl-5" lang="en">
              {drawing.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
        </section>
        <section className="flex min-w-0 flex-col gap-2">
          <h2 className="font-extrabold text-2xl">{t("sources")}</h2>
          <ul className="flex flex-col gap-1">
            {drawing.sources.map((source) => (
              <li className="truncate" key={source}>
                <a className="underline underline-offset-4" href={source} rel="noreferrer" target="_blank">
                  {source.replace(/^https?:\/\/(?:www\.)?/, "")}
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
