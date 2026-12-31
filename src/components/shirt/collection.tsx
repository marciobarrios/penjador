"use client";

import { BrushIcon, LayoutGridIcon, ShirtIcon, StretchHorizontalIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/app/empty-state";
import { OptionSelect } from "@/components/app/option-select";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { decadeOf, SHIRT_STATES } from "@/lib/domain";
import type { ShirtState } from "@/lib/domain";
import type { ShirtCard } from "@/lib/shirt";
import { Rail } from "./rail";
import { ShirtGrid } from "./shirt-grid";

const VIEWS = ["rail", "grid", "drawn"] as const;
const ALL = "all";
const noFilters = { decade: ALL, club: ALL, maker: ALL };

/** Unique values in the order people look for them: the most frequent first. */
function byFrequency(values: ReadonlyArray<string>): Array<string> {
  const counts = new Map<string, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts].toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([value]) => value);
}

/** Someone's shirts, on the rail or in a grid, which opens first when there are photos to see, with filters once there is something to filter. */
export function Collection({
  shirts,
  isOwn,
  children,
}: {
  shirts: ReadonlyArray<ShirtCard>;
  isOwn: boolean;
  /** Shown when there are no shirts at all. */
  children?: ReactNode;
}) {
  const t = useTranslations("shirt.rail");
  const [state, setState] = useState<ShirtState>("owned");
  const [view, setView] = useState<(typeof VIEWS)[number]>(
    shirts.some(({ photo }) => photo !== null) ? "grid" : "rail",
  );
  const [filters, setFilters] = useState(noFilters);

  const inState = shirts.filter((shirt) => shirt.state === state);
  const shown = inState.filter(
    ({ kit, club }) =>
      (filters.decade === ALL || String(decadeOf(kit.seasonStart)) === filters.decade) &&
      (filters.club === ALL || club.slug === filters.club) &&
      (filters.maker === ALL || kit.maker === filters.maker),
  );
  // Without photos the grid already shows them all drawn.
  const canDraw = shirts.some(({ photo }) => photo !== null) && shirts.some(({ kit }) => kit.drawing !== null);
  const isFiltered = Object.values(filters).some((value) => value !== ALL);
  const clubNames = new Map(inState.map(({ club }) => [club.slug, club.name]));
  const all = { value: ALL, label: t("filter.all") };
  const decades = [...new Set(inState.map(({ kit }) => decadeOf(kit.seasonStart)))].toSorted((a, b) => a - b);

  return (
    <section className="flex flex-col gap-6">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 sm:px-6">
        <ToggleGroup
          onValueChange={(next) => {
            const chosen = SHIRT_STATES.find((option) => option === next[0]);
            if (chosen !== undefined) {
              setState(chosen);
              setFilters(noFilters);
            }
          }}
          value={[state]}
        >
          <ToggleGroupItem value="owned">{t("owned")}</ToggleGroupItem>
          <ToggleGroupItem value="wishlist">{t("wishlist")}</ToggleGroupItem>
        </ToggleGroup>
        <p aria-live="polite" className="text-muted-foreground text-sm tabular-nums">
          {t("count", { count: shown.length })}
        </p>
        {inState.length > 1 && (
          <div className="order-last flex w-full items-center justify-end gap-2 md:order-none md:w-auto md:flex-1">
            <div className="min-w-0 flex-1 md:w-32 md:flex-none">
              <OptionSelect
                label={t("filter.decade")}
                onChange={(decade) => setFilters({ ...filters, decade })}
                options={[
                  { ...all, label: t("filter.decade") },
                  ...decades.map((decade) => ({
                    value: String(decade),
                    label: t("decade", { decade: String(decade) }),
                  })),
                ]}
                value={filters.decade}
              />
            </div>
            <div className="min-w-0 flex-1 md:w-40 md:flex-none">
              <OptionSelect
                label={t("filter.club")}
                onChange={(club) => setFilters({ ...filters, club })}
                options={[
                  { ...all, label: t("filter.club") },
                  ...byFrequency(inState.map(({ club }) => club.slug)).map((slug) => ({
                    value: slug,
                    label: clubNames.get(slug) ?? slug,
                  })),
                ]}
                value={filters.club}
              />
            </div>
            <div className="min-w-0 flex-1 md:w-32 md:flex-none">
              <OptionSelect
                label={t("filter.maker")}
                onChange={(maker) => setFilters({ ...filters, maker })}
                options={[
                  { ...all, label: t("filter.maker") },
                  ...byFrequency(inState.flatMap(({ kit }) => kit.maker ?? [])).map((maker) => ({
                    value: maker,
                    label: maker,
                  })),
                ]}
                value={filters.maker}
              />
            </div>
          </div>
        )}
        {inState.length > 1 && (
          <ToggleGroup
            aria-label={t("view.label")}
            className="ms-auto md:ms-0"
            onValueChange={(next) => {
              const chosen = VIEWS.find((option) => option === next[0]);
              if (chosen !== undefined) {
                setView(chosen);
              }
            }}
            value={[view]}
          >
            <ToggleGroupItem aria-label={t("view.rail")} value="rail">
              <StretchHorizontalIcon />
            </ToggleGroupItem>
            <ToggleGroupItem aria-label={t("view.grid")} value="grid">
              <LayoutGridIcon />
            </ToggleGroupItem>
            {canDraw && (
              <ToggleGroupItem aria-label={t("view.drawn")} value="drawn">
                <BrushIcon />
              </ToggleGroupItem>
            )}
          </ToggleGroup>
        )}
      </div>
      {shown.length === 0 ? (
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
          <EmptyState
            description={isFiltered ? t("empty.filtered") : isOwn ? t("empty.own") : t("empty.other")}
            icon={ShirtIcon}
            title={t("empty.title")}
          >
            {isFiltered ? (
              <Button onClick={() => setFilters(noFilters)} variant="outline">
                {t("clear")}
              </Button>
            ) : (
              children
            )}
          </EmptyState>
        </div>
      ) : view === "rail" ? (
        // A new set of shirts starts from the beginning of the rail.
        <Rail key={`${state}-${Object.values(filters).join("-")}`} shirts={shown} />
      ) : (
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
          <ShirtGrid isDrawn={view === "drawn"} shirts={shown} />
        </div>
      )}
    </section>
  );
}
