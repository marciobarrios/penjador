import { ScrollTextIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Pager } from "@/components/admin/pager";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { pageParam } from "@/lib/admin-params";
import { adminMetadata } from "@/server/admin/guard";
import { listLog } from "@/server/admin/log";
import type { LogEntry } from "@/server/admin/log";
import { requireAdmin } from "@/server/session";

export const generateMetadata = (): Promise<Metadata> => adminMetadata("log");

/** The admin page of what a line in the log is about. */
function hrefOf(target: string): string | null {
  const [type, id] = target.split(":");
  switch (type) {
    case "kit":
      return `/admin/catalogue/${id}`;
    case "club":
      return `/admin/clubs/${id}`;
    case "user":
      return `/admin/people/${id}`;
    case "invite":
      return "/admin/invites";
    case "drawing":
      return `/admin/drawings/${id}`;
    case "report":
      return "/admin/reports?status=resolved";
    default:
      return null;
  }
}

export default async function LogPage({ searchParams }: PageProps<"/admin/log">) {
  await requireAdmin();
  const params = await searchParams;
  const [t, kinds, format, list] = await Promise.all([
    getTranslations("admin.log"),
    getTranslations("common.kind"),
    getFormatter(),
    listLog(pageParam(params)),
  ]);
  const extra = ({ details }: LogEntry) =>
    [
      details.role === undefined ? null : t(`roles.${details.role}`),
      details.resolution === undefined ? null : t(`resolutions.${details.resolution}`),
    ].filter((part) => part !== null);
  const label = ({ details, target }: LogEntry) =>
    [details.label ?? target, details.kind === undefined ? null : kinds(details.kind)]
      .filter((part) => part !== null)
      .join(" · ");
  return (
    <>
      <PageHeader description={t("description")} title={t("title")} />
      {list.rows.length === 0 ? (
        <EmptyState description={t("emptyDescription")} icon={ScrollTextIcon} title={t("emptyTitle")} />
      ) : (
        <Table variant="card">
          <TableHeader>
            <TableRow>
              <TableHead>{t("what")}</TableHead>
              <TableHead className="max-sm:hidden">{t("who")}</TableHead>
              <TableHead className="max-sm:w-0 max-sm:px-0">
                <span className="max-sm:hidden">{t("when")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.rows.map((entry) => {
              const href = hrefOf(entry.target);
              const who = entry.admin === null ? t("commandLine") : `@${entry.admin}`;
              const when = format.dateTime(entry.createdAt, { dateStyle: "medium", timeStyle: "short" });
              return (
                <TableRow key={entry.id}>
                  <TableCell className="whitespace-normal">
                    <div className="flex flex-col gap-1 leading-snug">
                      <span className="font-medium">{[t(`actions.${entry.action}`), ...extra(entry)].join(": ")}</span>
                      {href === null ? (
                        <span>{label(entry)}</span>
                      ) : (
                        <Link className="w-fit underline underline-offset-4" href={href}>
                          {label(entry)}
                        </Link>
                      )}
                      {entry.details.intoLabel !== undefined && entry.details.into !== undefined && (
                        <Link
                          className="w-fit underline underline-offset-4"
                          href={hrefOf(entry.details.into) ?? "/admin/catalogue"}
                        >
                          → {entry.details.intoLabel}
                        </Link>
                      )}
                      <span className="text-muted-foreground sm:hidden">
                        {who} · {when}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="max-sm:hidden">{who}</TableCell>
                  <TableCell className="max-sm:px-0">
                    <span className="max-sm:hidden">{when}</span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      <Pager {...list} params={params} path="/admin/log" />
    </>
  );
}
