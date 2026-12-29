import { LockIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Hanger } from "@/components/shirt/hanger";
import { HungShirt } from "@/components/shirt/hung-shirt";
import type { ListSummary } from "@/lib/lists";

/** Lists as short rails: the first few shirts hang on each card. */
export function ListCards({ lists, showOwner = false }: { lists: ReadonlyArray<ListSummary>; showOwner?: boolean }) {
  const t = useTranslations("social.lists");
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {lists.map((list) => (
        <li key={list.id}>
          <Link
            className="group flex h-full flex-col overflow-hidden rounded-xl border bg-card outline-none transition-colors hover:border-input focus-visible:ring-2 focus-visible:ring-ring"
            href={`/lists/${list.id}`}
          >
            <span aria-hidden="true" className="rail-small relative block bg-muted px-4 pb-5">
              <span className="rail-tube absolute inset-x-0 top-3" />
              <span className="relative grid h-60 grid-cols-4 gap-3">
                {list.covers.length === 0 && <Hanger className="col-span-4 mx-auto h-24 self-start opacity-40" />}
                {list.covers.map((shirt) => (
                  <span
                    className="min-w-0 transition-transform duration-300 group-hover:translate-y-0.5"
                    key={shirt.id}
                  >
                    <HungShirt shirt={shirt} />
                  </span>
                ))}
              </span>
            </span>
            <span className="flex flex-col gap-0.5 p-4">
              <span className="line-clamp-2 font-bold font-heading text-2xl leading-tight">{list.title}</span>
              <span className="flex items-center gap-1.5 text-muted-foreground text-sm">
                {t("count", { count: list.count })}
                {showOwner && <span className="truncate">· @{list.owner.username}</span>}
                {list.visibility === "private" && (
                  <LockIcon aria-label={t("private")} className="size-3.5" role="img" />
                )}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
