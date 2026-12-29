import { FlagIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import type { Resolution } from "@/actions/admin/reports";
import { SelectFilter } from "@/components/admin/filters";
import { Pager } from "@/components/admin/pager";
import { Thumb } from "@/components/admin/thumb";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { choiceParam, pageParam } from "@/lib/admin-params";
import { adminMetadata } from "@/server/admin/guard";
import { listReports } from "@/server/admin/reports";
import type { Report } from "@/server/admin/reports";
import { requireAdmin } from "@/server/session";
import { AllowPublic, Resolve } from "./resolve";

export const generateMetadata = (): Promise<Metadata> => adminMetadata("reports");

/** What can be done about a report, given what it is about. */
function options({ targetType, target }: Report, viewerId: string): Array<Resolution> {
  const owner = target?.owner ?? null;
  const canHide = (targetType === "shirt" || targetType === "list") && target?.isPublic === true;
  const canSuspend = owner !== null && !owner.isSuspended && owner.id !== viewerId;
  return [...(canHide ? (["hide"] as const) : []), ...(canSuspend ? (["suspend"] as const) : []), "done", "dismiss"];
}

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const viewer = await requireAdmin();
  const params = await searchParams;
  const status = choiceParam(params, "status", ["open", "resolved"], "open");
  const [t, format, list] = await Promise.all([
    getTranslations("admin.reports"),
    getFormatter(),
    listReports({ status, page: pageParam(params) }, viewer.id),
  ]);
  const date = (value: Date) => format.dateTime(value, { dateStyle: "medium" });
  return (
    <>
      <PageHeader description={t("description")} title={t("title")} />
      <SelectFilter
        label={t("filter")}
        name="status"
        options={[
          { value: "open", label: t("open") },
          { value: "resolved", label: t("resolvedFilter") },
        ]}
      />
      {list.rows.length === 0 ? (
        <EmptyState description={t(`empty.${status}.description`)} icon={FlagIcon} title={t(`empty.${status}.title`)} />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {list.rows.map((report) => {
            const { target } = report;
            const name = target === null ? t("gone") : (target.label ?? t("private"));
            return (
              <li className="flex gap-3 p-4" key={report.id}>
                {report.targetType === "shirt" && <Thumb alt={name} photo={report.photo} />}
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <p className="flex flex-wrap items-center gap-2">
                    <Badge variant="warning">{t(`reasons.${report.reason}`)}</Badge>
                    <Badge variant="secondary">{t(`targets.${report.targetType}`)}</Badge>
                    {target?.href === null || target === null ? (
                      <span className="font-medium">{name}</span>
                    ) : (
                      <Link className="font-medium underline underline-offset-4" href={target.href}>
                        {name}
                      </Link>
                    )}
                  </p>
                  {report.note !== "" && <p className="max-w-prose break-words">“{report.note}”</p>}
                  <p className="text-muted-foreground text-sm">
                    {[
                      report.reporter === null
                        ? t("deletedPerson")
                        : t("by", { person: `@${report.reporter.username}` }),
                      date(report.createdAt),
                    ].join(" · ")}
                    {target !== null && target.owner !== null && (
                      <>
                        {" · "}
                        <Link className="underline underline-offset-4" href={`/admin/people/${target.owner.id}`}>
                          {t("owner", { person: `@${target.owner.username}` })}
                        </Link>
                      </>
                    )}
                  </p>
                  {report.resolvedAt === null ? (
                    <Resolve id={report.id} options={options(report, viewer.id)} />
                  ) : (
                    <>
                      <p className="text-sm">
                        {t("resolvedBy", {
                          date: date(report.resolvedAt),
                          person: report.resolvedBy === null ? t("deletedPerson") : `@${report.resolvedBy}`,
                        })}
                      </p>
                      {target?.isHidden === true && <AllowPublic id={report.id} />}
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pager {...list} params={params} path="/admin/reports" />
    </>
  );
}
