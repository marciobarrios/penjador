"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("common");
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="font-extrabold text-4xl">{t("errorPage.title")}</h1>
      <p className="text-muted-foreground">{t("errorPage.body")}</p>
      <Button className="mt-3" onClick={reset}>
        {t("actions.retry")}
      </Button>
    </div>
  );
}
