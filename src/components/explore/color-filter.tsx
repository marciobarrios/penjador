import Link from "next/link";
import { useTranslations } from "next-intl";
import { COLOR_NAMES, COLORS } from "@/lib/domain";
import { exploreHref } from "@/lib/explore";
import type { Filters } from "@/lib/explore";
import { cn } from "@/lib/utils";

/** Colours are picked by looking at them. Choosing the one already chosen takes it away. */
export function ColorFilter({ filters }: { filters: Filters }) {
  const t = useTranslations("common.color");
  const labels = useTranslations("explore.filters");
  return (
    <nav aria-label={labels("color")}>
      <ul className="flex flex-wrap gap-2">
        {COLOR_NAMES.map((color) => {
          const isChosen = filters.color === color;
          return (
            <li key={color}>
              <Link
                aria-current={isChosen ? "true" : undefined}
                aria-label={t(color)}
                className={cn(
                  "block size-8 rounded-full border border-input outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  isChosen && "ring-2 ring-foreground ring-offset-2 ring-offset-background",
                )}
                href={exploreHref(filters, { color: isChosen ? null : color })}
                scroll={false}
                style={{ backgroundColor: COLORS[color] }}
                title={t(color)}
              />
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
