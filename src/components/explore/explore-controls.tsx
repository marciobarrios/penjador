"use client";

import { SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { OptionSelect } from "@/components/app/option-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { countryName } from "@/lib/country";
import { exploreHref } from "@/lib/explore";
import type { Filters } from "@/lib/explore";

const ALL = "all";

/** The search box and the menus. Everything they say lives in the address, so a search can be shared. */
export function ExploreControls({
  filters,
  options,
}: {
  filters: Filters;
  options: { decades: ReadonlyArray<number>; makers: ReadonlyArray<string>; countries: ReadonlyArray<string> };
}) {
  const t = useTranslations("explore");
  const locale = useLocale();
  const router = useRouter();
  const [text, setText] = useState(filters.q);
  const [pending, startTransition] = useTransition();
  // The address can change without this form: following a link, or going back.
  const [seen, setSeen] = useState(filters.q);
  if (seen !== filters.q) {
    setSeen(filters.q);
    setText(filters.q);
  }
  const go = (change: Partial<Filters>) => {
    startTransition(() => {
      router.push(exploreHref({ ...filters, q: text.trim() }, change), { scroll: false });
    });
  };
  // What the address asks for stays on the menu even when nothing matches it.
  const decades = [...new Set([...options.decades, ...(filters.decade === null ? [] : [filters.decade])])];
  const makers = [...new Set([...options.makers, ...(filters.maker === null ? [] : [filters.maker])])];
  const countries = [...new Set([...options.countries, ...(filters.country === null ? [] : [filters.country])])];

  return (
    <div aria-busy={pending} className="flex flex-col gap-3">
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          go({ q: text.trim() });
        }}
        role="search"
      >
        <Input
          aria-label={t("search")}
          maxLength={80}
          name="q"
          onChange={(event) => setText(event.target.value)}
          placeholder={t("searchPlaceholder")}
          size="lg"
          type="search"
          value={text}
        />
        <Button aria-label={t("search")} loading={pending} size="lg" type="submit">
          <SearchIcon />
          <span className="hidden sm:inline">{t("search")}</span>
        </Button>
      </form>
      <div aria-label={t("filters.label")} className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap" role="group">
        <div className="min-w-0 sm:w-40">
          <OptionSelect
            label={t("filters.decade")}
            onChange={(value) => go({ decade: value === ALL ? null : Number(value) })}
            options={[
              { value: ALL, label: t("filters.decade") },
              ...decades
                .toSorted((a, b) => a - b)
                .map((decade) => ({ value: String(decade), label: t("decade", { decade: String(decade) }) })),
            ]}
            value={filters.decade === null ? ALL : String(filters.decade)}
          />
        </div>
        <div className="min-w-0 sm:w-44">
          <OptionSelect
            label={t("filters.maker")}
            onChange={(value) => go({ maker: value === ALL ? null : value })}
            options={[
              { value: ALL, label: t("filters.maker") },
              ...makers.toSorted((a, b) => a.localeCompare(b)).map((maker) => ({ value: maker, label: maker })),
            ]}
            value={filters.maker ?? ALL}
          />
        </div>
        <div className="min-w-0 sm:w-44">
          <OptionSelect
            label={t("filters.country")}
            onChange={(value) => go({ country: value === ALL ? null : value })}
            options={[
              { value: ALL, label: t("filters.country") },
              ...countries
                .map((code) => ({ value: code, label: countryName(code, locale) }))
                .toSorted((a, b) => a.label.localeCompare(b.label, locale)),
            ]}
            value={filters.country ?? ALL}
          />
        </div>
      </div>
    </div>
  );
}
