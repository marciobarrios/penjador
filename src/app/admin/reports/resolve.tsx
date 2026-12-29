"use client";

import { useTranslations } from "next-intl";
import { allowPublic, resolveReport } from "@/actions/admin/reports";
import type { Resolution } from "@/actions/admin/reports";
import { ConfirmButton } from "@/components/app/confirm-button";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";

export function Resolve({ id, options }: { id: number; options: ReadonlyArray<Resolution> }) {
  const t = useTranslations("admin.reports");
  const { run, pending } = useAction();
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) =>
        option === "hide" || option === "suspend" ? (
          <ConfirmButton
            action={() => resolveReport(id, option)}
            confirm={t(`resolutions.${option}`)}
            description={t(`consequences.${option}`)}
            key={option}
            size="sm"
            success={t("resolved")}
            title={t(`confirmTitle.${option}`)}
            variant="destructive-outline"
          >
            {t(`resolutions.${option}`)}
          </ConfirmButton>
        ) : (
          <Button
            disabled={pending}
            key={option}
            onClick={() => run(() => resolveReport(id, option), { success: t("resolved") })}
            size="sm"
            variant="outline"
          >
            {t(`resolutions.${option}`)}
          </Button>
        ),
      )}
    </div>
  );
}

/** Undoes "Make private", for when it was a mistake or has been put right. */
export function AllowPublic({ id }: { id: number }) {
  const t = useTranslations("admin.reports");
  const { run, pending } = useAction();
  return (
    <Button
      className="self-start"
      loading={pending}
      onClick={() => run(() => allowPublic(id), { success: t("allowed") })}
      size="sm"
      variant="outline"
    >
      {t("allow")}
    </Button>
  );
}
