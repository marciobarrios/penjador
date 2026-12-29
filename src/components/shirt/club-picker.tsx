"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { findClubs } from "@/actions/shirts";
import {
  Combobox,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
} from "@/components/ui/combobox";
import { countryName } from "@/lib/country";
import type { Club } from "@/server/clubs";

/** Searches the catalogue while typing. */
export function ClubPicker({
  value,
  onChange,
  label,
}: {
  value: Club | null;
  onChange: (club: Club | null) => void;
  label: string;
}) {
  const t = useTranslations("shirt.form");
  const locale = useLocale();
  const [text, setText] = useState("");
  const [found, setFound] = useState<Array<Club>>([]);

  useEffect(() => {
    if (text.trim().length < 2 || text === value?.name) {
      return;
    }
    let isStale = false;
    const search = async () => {
      const clubs = await findClubs(text).catch(() => []);
      if (!isStale) {
        setFound(clubs);
      }
    };
    const timer = setTimeout(() => void search(), 200);
    return () => {
      isStale = true;
      clearTimeout(timer);
    };
  }, [text, value]);

  const items = value === null || found.some(({ id }) => id === value.id) ? found : [value, ...found];
  return (
    <Combobox
      // The server has filtered them already, with aliases that are not shown here.
      filter={null}
      isItemEqualToValue={(a: Club, b: Club) => a.id === b.id}
      itemToStringLabel={(club: Club) => club.name}
      items={items}
      onInputValueChange={(next) => setText(next)}
      onValueChange={(club: Club | null) => onChange(club)}
      value={value}
    >
      <ComboboxInput aria-label={label} className="w-full" placeholder={t("clubPlaceholder")} size="lg" />
      <ComboboxPopup>
        <ComboboxEmpty>{t("clubEmpty")}</ComboboxEmpty>
        <ComboboxList>
          {(club: Club) => (
            <ComboboxItem key={club.id} value={club}>
              <span className="flex w-full items-baseline justify-between gap-3">
                <span className="truncate">{club.name}</span>
                {club.kind === "club" && (
                  <span className="shrink-0 text-muted-foreground text-xs">{countryName(club.country, locale)}</span>
                )}
              </span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxPopup>
    </Combobox>
  );
}
