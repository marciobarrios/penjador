import { ExternalLinkIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { KitPeriod } from "@/lib/catalog";
import { seasonLabel } from "@/lib/domain";

/** A period runs from the season it starts in to the end of its last one. */
const years = ({ start, end }: KitPeriod) => `${seasonLabel(start, start + 1)} – ${seasonLabel(end, end + 1)}`;

function sourceName(url: string): string {
  try {
    const { hostname, pathname } = new URL(url);
    const title = decodeURIComponent(pathname.split("/").at(-1) ?? "").replaceAll("_", " ");
    return `${hostname.replace(/^www\./, "")}${title === "" ? "" : ` · ${title}`}`;
  } catch {
    return url;
  }
}

/** Who made and who sponsored a club's shirts, drawn on one line of years. */
export function Timeline({ periods }: { periods: ReadonlyArray<KitPeriod> }) {
  const t = useTranslations("explore.club");
  const from = Math.min(...periods.map((period) => period.start));
  const to = Math.max(...periods.map((period) => period.end)) + 1;
  const span = to - from;
  const percent = (amount: number) => `${(amount / span) * 100}%`;
  const firstDecade = Math.ceil(from / 10) * 10;
  const decades = Array.from(
    { length: Math.max(0, Math.ceil((to - firstDecade) / 10)) },
    (_, i) => firstDecade + i * 10,
  );
  // Labels closer than this to each other would run together on a phone.
  const step = span > 60 ? 2 : 1;
  const sources = [...new Set(periods.map((period) => period.sourceUrl))];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-6 rounded-xl border bg-card p-4 sm:p-6">
        {(["maker", "sponsor"] as const).map((kind) => {
          const rows = new Map<string, Array<KitPeriod>>();
          for (const period of periods.filter((candidate) => candidate.kind === kind)) {
            rows.set(period.value, [...(rows.get(period.value) ?? []), period]);
          }
          if (rows.size === 0) {
            return null;
          }
          return (
            <section className="flex flex-col gap-2" key={kind}>
              <h3 className="font-bold text-xl">{t(kind === "maker" ? "makers" : "sponsors")}</h3>
              <ul className="flex flex-col gap-3 sm:gap-1.5">
                {[...rows].map(([value, spans]) => (
                  <li className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-4" key={value}>
                    <span className="flex min-w-0 items-baseline justify-between gap-2 sm:flex-col sm:items-start sm:gap-0">
                      <span className="truncate font-medium">{value}</span>
                      <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
                        {spans.map((period) => years(period)).join(", ")}
                      </span>
                    </span>
                    <span aria-hidden="true" className="relative block h-4 rounded-xs bg-muted sm:col-span-3">
                      {spans.map((period) => (
                        <span
                          className={
                            kind === "maker"
                              ? "woven absolute inset-y-0 rounded-xs"
                              : "absolute inset-y-0 rounded-xs border border-foreground/30 bg-flag"
                          }
                          key={period.start}
                          style={{ left: percent(period.start - from), width: percent(period.end + 1 - period.start) }}
                        />
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        <div aria-hidden="true" className="grid gap-x-4 sm:grid-cols-4">
          <span className="relative block h-5 border-t text-muted-foreground text-xs tabular-nums sm:col-span-3 sm:col-start-2">
            {decades
              .filter((_, index) => index % step === 0)
              .map((decade) => (
                <span className="absolute top-1 border-s ps-1" key={decade} style={{ left: percent(decade - from) }}>
                  {decade}
                </span>
              ))}
          </span>
        </div>
      </div>
      <ul className="flex flex-col gap-1 text-muted-foreground text-sm">
        {sources.map((url) => (
          <li key={url}>
            {t("source")}:{" "}
            <a
              className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-foreground"
              href={url}
              rel="noopener noreferrer"
              target="_blank"
            >
              {sourceName(url)}
              <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
