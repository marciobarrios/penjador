import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import type { SearchParams } from "@/lib/admin-params";

/** How many there are, and the way to the other pages of them. */
export async function Pager({
  path,
  params,
  page,
  pages,
  total,
}: {
  path: string;
  params: SearchParams;
  page: number;
  pages: number;
  total: number;
}) {
  const t = await getTranslations("admin.pager");
  const href = (to: number) => {
    const next = new URLSearchParams();
    for (const [name, value] of Object.entries(params)) {
      if (typeof value === "string" && name !== "page") {
        next.set(name, value);
      }
    }
    if (to > 1) {
      next.set("page", String(to));
    }
    return next.size === 0 ? path : `${path}?${next}`;
  };
  // Past the last page there is nothing to count, but there must still be a way back.
  if (total === 0 && page === 1) {
    return null;
  }
  return (
    <nav aria-label={t("label")} className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-muted-foreground text-sm tabular-nums">
        {total === 0 ? t("beyond") : t("total", { count: total })}
      </p>
      {(pages > 1 || page > 1) && (
        <div className="flex items-center gap-2">
          {page > 1 && (
            <Button render={<Link href={href(total === 0 ? 1 : page - 1)} />} size="sm" variant="outline">
              <ChevronLeftIcon />
              {t("previous")}
            </Button>
          )}
          {total > 0 && <span className="text-sm tabular-nums">{t("page", { page, pages })}</span>}
          {page < pages && (
            <Button render={<Link href={href(page + 1)} />} size="sm" variant="outline">
              {t("next")}
              <ChevronRightIcon />
            </Button>
          )}
        </div>
      )}
    </nav>
  );
}
