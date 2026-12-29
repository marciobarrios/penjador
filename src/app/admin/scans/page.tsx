import { ScanLineIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { SelectFilter } from "@/components/admin/filters";
import { Pager } from "@/components/admin/pager";
import { Thumb } from "@/components/admin/thumb";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { choiceParam, pageParam } from "@/lib/admin-params";
import { seasonLabel } from "@/lib/domain";
import { adminMetadata } from "@/server/admin/guard";
import { listScans, SCAN_FILTERS } from "@/server/admin/scans";
import { requireAdmin } from "@/server/session";

export const generateMetadata = (): Promise<Metadata> => adminMetadata("scans");

const statusBadge = { running: "info", done: "success", failed: "error", refunded: "secondary" } as const;
const verdictBadge = { confirmed: "success", conflict: "error", unknown: "secondary" } as const;

export default async function ScansPage({ searchParams }: PageProps<"/admin/scans">) {
  const viewer = await requireAdmin();
  const params = await searchParams;
  const filter = choiceParam(params, "result", SCAN_FILTERS, "all");
  const [t, kinds, format, list] = await Promise.all([
    getTranslations("admin.scans"),
    getTranslations("common.kind"),
    getFormatter(),
    listScans({ filter, page: pageParam(params) }, viewer.id),
  ]);
  return (
    <>
      <PageHeader description={t("description")} title={t("title")} />
      <SelectFilter
        label={t("filter")}
        name="result"
        options={SCAN_FILTERS.map((value) => ({ value, label: t(`filters.${value}`) }))}
      />
      {list.rows.length === 0 ? (
        <EmptyState description={t("emptyDescription")} icon={ScanLineIcon} title={t("emptyTitle")} />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {list.rows.map((scan) => {
            const { read, saved } = scan;
            const team = read === null || read.team === null ? t("unknownTeam") : read.team;
            const kept = [
              ["club", scan.clubKept],
              ["season", scan.seasonKept],
            ] as const;
            return (
              <li className="flex gap-3 p-4" key={scan.id}>
                <Thumb alt={team} photo={scan.photo} />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <p className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusBadge[scan.status]}>{t(`status.${scan.status}`)}</Badge>
                    {scan.person === null || scan.person === "private" ? (
                      <span className="text-muted-foreground">
                        {t(scan.person === null ? "deletedPerson" : "privatePerson")}
                      </span>
                    ) : (
                      <Link
                        className="font-medium underline-offset-4 hover:underline"
                        href={`/admin/people/${scan.person.id}`}
                      >
                        @{scan.person.username}
                      </Link>
                    )}
                    <span className="text-muted-foreground text-sm">
                      {format.dateTime(scan.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                  </p>
                  {read !== null && (
                    <>
                      <p>
                        <span className="text-muted-foreground">{t("read")} </span>
                        {read.isShirt
                          ? [team, read.season, read.kind === null ? null : kinds(read.kind), read.maker, read.sponsor]
                              .filter((part) => part !== null)
                              .join(" · ")
                          : t("notAShirt")}
                      </p>
                      <p className="flex flex-wrap items-center gap-1.5">
                        <span className="text-muted-foreground">{t("check")}</span>
                        {(["maker", "sponsor", "season"] as const).map((part) => (
                          <Badge key={part} variant={verdictBadge[read.check[part]]}>
                            {t(`parts.${part}`)}: {t(`verdicts.${read.check[part]}`)}
                          </Badge>
                        ))}
                      </p>
                    </>
                  )}
                  {scan.status === "done" && (
                    <p className="flex flex-wrap items-center gap-1.5">
                      <span className="text-muted-foreground">{t("person")}</span>
                      {kept.every(([, isKept]) => isKept === null) ? (
                        <span>{t("notSaved")}</span>
                      ) : (
                        kept.map(([part, isKept]) => (
                          <Badge key={part} variant={isKept ? "success" : "warning"}>
                            {t(`parts.${part}`)}: {t(isKept ? "kept" : "changed")}
                          </Badge>
                        ))
                      )}
                      {saved !== null && (
                        <Link className="underline underline-offset-4" href={`/shirt/${saved.shirtId}`}>
                          {saved.club} {seasonLabel(saved.seasonStart, saved.seasonEnd)} · {kinds(saved.kind)}
                        </Link>
                      )}
                      {saved === null && scan.isSaved && (
                        <span className="text-muted-foreground text-sm">{t("privateShirt")}</span>
                      )}
                    </p>
                  )}
                  <p className="text-muted-foreground text-sm tabular-nums">
                    {[
                      format.number(scan.costUsd, { style: "currency", currency: "USD", maximumFractionDigits: 4 }),
                      scan.durationMs === null
                        ? null
                        : format.number(scan.durationMs / 1000, {
                            style: "unit",
                            unit: "second",
                            maximumFractionDigits: 1,
                          }),
                      scan.model,
                    ]
                      .filter((part) => part !== null)
                      .join(" · ")}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pager {...list} params={params} path="/admin/scans" />
    </>
  );
}
