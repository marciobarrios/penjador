"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toastManager } from "@/components/ui/toast";
import type { SavedKit } from "@/lib/shirt";

/** Says a shirt was saved, and what its catalogue entry did not take from the person, with the way to correct it. */
export function useSaved() {
  const t = useTranslations("shirt.kept");
  const router = useRouter();
  return (success: string, { slug, kept }: SavedKit) => {
    if (kept.length === 0) {
      toastManager.add({ type: "success", title: success });
      return;
    }
    toastManager.add({
      type: "warning",
      title: t("title"),
      description: t("body", { fields: kept.map((field) => t(`fields.${field}`)).join(", ") }),
      actionProps: { children: t("open"), onClick: () => router.push(`/kits/${slug}`) },
      timeout: 12_000,
    });
  };
}
