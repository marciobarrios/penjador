import { ShieldIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { SearchFilter } from "@/components/admin/filters";
import { Pager } from "@/components/admin/pager";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { pageParam, textParam } from "@/lib/admin-params";
import { countryName } from "@/lib/country";
import { listClubs } from "@/server/admin/clubs";
import { adminMetadata } from "@/server/admin/guard";
import { requireAdmin } from "@/server/session";
import { NewClub } from "./new-club";

export const generateMetadata = (): Promise<Metadata> => adminMetadata("clubs");

export default async function ClubsPage({ searchParams }: PageProps<"/admin/clubs">) {
  await requireAdmin();
  const params = await searchParams;
  const [t, locale, list] = await Promise.all([
    getTranslations("admin.clubs"),
    getLocale(),
    listClubs({ q: textParam(params, "q"), page: pageParam(params) }),
  ]);
  return (
    <>
      <PageHeader description={t("description")} title={t("title")}>
        <NewClub />
      </PageHeader>
      <SearchFilter label={t("search")} />
      {list.rows.length === 0 ? (
        <EmptyState description={t("emptyDescription")} icon={ShieldIcon} title={t("emptyTitle")} />
      ) : (
        <Table variant="card">
          <TableHeader>
            <TableRow>
              <TableHead>{t("name")}</TableHead>
              <TableHead className="max-sm:hidden">{t("country")}</TableHead>
              <TableHead className="text-end">{t("kits")}</TableHead>
              <TableHead className="text-end">{t("periods")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.rows.map((club) => {
              const place = club.kind === "national" ? t("kinds.national") : countryName(club.country, locale);
              return (
                <TableRow key={club.id}>
                  <TableCell className="whitespace-normal">
                    <div className="flex flex-col gap-1">
                      <Link
                        className="font-medium leading-snug underline-offset-4 hover:underline"
                        href={`/admin/clubs/${club.id}`}
                      >
                        {club.name}
                      </Link>
                      <span className="text-muted-foreground sm:hidden">{place}</span>
                    </div>
                  </TableCell>
                  <TableCell className="max-sm:hidden">{place}</TableCell>
                  <TableCell className="text-end tabular-nums">{club.kits}</TableCell>
                  <TableCell className="text-end tabular-nums">{club.periods}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      <Pager {...list} params={params} path="/admin/clubs" />
    </>
  );
}
