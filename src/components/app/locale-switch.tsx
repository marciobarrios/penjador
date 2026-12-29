"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { setLocale } from "@/actions/account";
import { Button } from "@/components/ui/button";
import { locales } from "@/i18n/config";

export function LocaleSwitch() {
  const t = useTranslations("common.locale");
  const current = useLocale();
  const [pending, startTransition] = useTransition();
  return (
    <div aria-label={t("label")} className="flex gap-1" role="group">
      {locales.map((locale) => (
        <Button
          aria-pressed={locale === current}
          disabled={pending}
          key={locale}
          lang={locale}
          onClick={() => {
            startTransition(async () => {
              await setLocale(locale);
            });
          }}
          size="sm"
          variant={locale === current ? "secondary" : "ghost"}
        >
          {t(locale)}
        </Button>
      ))}
    </div>
  );
}
