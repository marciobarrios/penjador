import { UsersIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { SearchFilter, SelectFilter } from "@/components/admin/filters";
import { Pager } from "@/components/admin/pager";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { choiceParam, pageParam, textParam } from "@/lib/admin-params";
import { adminMetadata } from "@/server/admin/guard";
import { listPeople, PEOPLE_FILTERS } from "@/server/admin/people";
import { requireAdmin } from "@/server/session";

export const generateMetadata = (): Promise<Metadata> => adminMetadata("people");

export default async function PeoplePage({ searchParams }: PageProps<"/admin/people">) {
  await requireAdmin();
  const params = await searchParams;
  const [t, format, list] = await Promise.all([
    getTranslations("admin.people"),
    getFormatter(),
    listPeople({
      q: textParam(params, "q"),
      filter: choiceParam(params, "filter", PEOPLE_FILTERS, "all"),
      page: pageParam(params),
    }),
  ]);
  return (
    <>
      <PageHeader description={t("description")} title={t("title")} />
      <div className="flex flex-wrap gap-3">
        <SearchFilter label={t("search")} />
        <SelectFilter
          label={t("filter")}
          name="filter"
          options={PEOPLE_FILTERS.map((value) => ({ value, label: t(`filters.${value}`) }))}
        />
      </div>
      {list.rows.length === 0 ? (
        <EmptyState description={t("emptyDescription")} icon={UsersIcon} title={t("emptyTitle")} />
      ) : (
        <Table variant="card">
          <TableHeader>
            <TableRow>
              <TableHead>{t("person")}</TableHead>
              <TableHead className="text-end">{t("shirts")}</TableHead>
              <TableHead className="max-sm:w-0 max-sm:px-0">
                <span className="max-sm:hidden">{t("joined")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.rows.map((person) => (
              <TableRow key={person.id}>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-col items-start gap-1">
                    <Link
                      className="font-medium leading-snug underline-offset-4 hover:underline"
                      href={`/admin/people/${person.id}`}
                    >
                      {person.displayName}
                    </Link>
                    <span className="flex flex-wrap items-center gap-2 text-muted-foreground">
                      @{person.username}
                      {person.role !== "member" && <Badge variant="info">{t(person.role)}</Badge>}
                      {person.isSuspended && <Badge variant="error">{t("suspended")}</Badge>}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="text-end tabular-nums">{person.shirts}</TableCell>
                <TableCell className="max-sm:px-0">
                  <span className="max-sm:hidden">{format.dateTime(person.createdAt, { dateStyle: "medium" })}</span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pager {...list} params={params} path="/admin/people" />
    </>
  );
}
