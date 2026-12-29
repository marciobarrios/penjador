import { ShirtIcon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SearchFilter, SelectFilter } from "@/components/admin/filters";
import { Pager } from "@/components/admin/pager";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { choiceParam, pageParam, textParam } from "@/lib/admin-params";
import { KIT_KINDS } from "@/lib/domain";
import { adminMetadata } from "@/server/admin/guard";
import { KIT_STATUSES, listKits } from "@/server/admin/kits";
import { requireAdmin } from "@/server/session";
import { KitTable } from "./kit-table";

export const generateMetadata = (): Promise<Metadata> => adminMetadata("catalogue");

export default async function CataloguePage({ searchParams }: PageProps<"/admin/catalogue">) {
  await requireAdmin();
  const params = await searchParams;
  const filters = {
    q: textParam(params, "q"),
    status: choiceParam(params, "status", ["all", ...KIT_STATUSES], "all"),
    kind: choiceParam(params, "kind", ["all", ...KIT_KINDS], "all"),
    page: pageParam(params),
  };
  const [t, kinds, list] = await Promise.all([
    getTranslations("admin.kits"),
    getTranslations("common.kind"),
    listKits(filters),
  ]);
  return (
    <>
      <PageHeader description={t("description")} title={t("title")} />
      <div className="flex flex-wrap gap-3">
        <SearchFilter label={t("search")} />
        <SelectFilter
          label={t("statusLabel")}
          name="status"
          options={[
            { value: "all", label: t("allStatuses") },
            ...KIT_STATUSES.map((status) => ({ value: status, label: t(`status.${status}`) })),
          ]}
        />
        <SelectFilter
          label={t("kind")}
          name="kind"
          options={[
            { value: "all", label: t("allKinds") },
            ...KIT_KINDS.map((kind) => ({ value: kind, label: kinds(kind) })),
          ]}
        />
      </div>
      {list.rows.length === 0 ? (
        <EmptyState description={t("emptyDescription")} icon={ShirtIcon} title={t("emptyTitle")} />
      ) : (
        <KitTable kits={list.rows} />
      )}
      <Pager {...list} params={params} path="/admin/catalogue" />
    </>
  );
}
