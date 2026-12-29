"use client";

import { ShareIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { toastManager } from "@/components/ui/toast";

/** The system's share sheet where there is one, and the link on the clipboard everywhere else. */
export function ShareButton({ path, title }: { path: string; title: string }) {
  const t = useTranslations("social");

  async function share() {
    const url = new URL(path, window.location.origin).href;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        // Closing the sheet is a choice, not a failure.
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toastManager.add({ type: "success", title: t("copied") });
    } catch {
      toastManager.add({ type: "error", title: t("copyFailed") });
    }
  }

  return (
    <Button onClick={() => void share()} variant="outline">
      <ShareIcon />
      {t("share")}
    </Button>
  );
}
