import Link from "next/link";
import { useTranslations } from "next-intl";
import { KitArt } from "@/components/shirt/kit-art";
import { KitPicture } from "@/components/shirt/shirt-image";
import type { KitSummary } from "@/lib/catalog";
import { seasonLabel } from "@/lib/domain";
import { cn } from "@/lib/utils";

/** Catalogue entries as small drawings. Inside a club's page its name goes without saying. */
export function KitCards({
  kits,
  showClub = true,
  isNarrow = false,
  hrefOf = ({ slug }) => `/kits/${slug}`,
}: {
  kits: ReadonlyArray<KitSummary>;
  showClub?: boolean;
  /** In a narrow page they never go past four in a row. */
  isNarrow?: boolean;
  hrefOf?: (kit: KitSummary) => string;
}) {
  const t = useTranslations("common.kind");
  return (
    <ul className={cn("grid grid-cols-2 gap-3 sm:grid-cols-4", !isNarrow && "lg:grid-cols-6")}>
      {kits.map((kit) => {
        const season = seasonLabel(kit.seasonStart, kit.seasonEnd);
        return (
          <li className="min-w-0" key={kit.id}>
            <Link
              className="group flex h-full flex-col items-center gap-2 rounded-xl border bg-card p-3 text-center outline-none transition-colors hover:border-input focus-visible:ring-2 focus-visible:ring-ring"
              href={hrefOf(kit)}
            >
              <span className="flex h-24 justify-center transition-transform duration-300 group-hover:-translate-y-0.5">
                {kit.drawing === null ? (
                  <KitArt colors={kit.colors} pattern={kit.pattern} />
                ) : (
                  <KitPicture alt="" drawing={kit.drawing} />
                )}
              </span>
              <span className="flex min-w-0 max-w-full flex-col">
                {showClub && (
                  <span className="truncate font-bold font-heading text-lg leading-tight">{kit.club.name}</span>
                )}
                <span className="text-sm tabular-nums">{showClub ? `${season} · ${t(kit.kind)}` : t(kit.kind)}</span>
                {kit.maker !== null && <span className="truncate text-muted-foreground text-xs">{kit.maker}</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
