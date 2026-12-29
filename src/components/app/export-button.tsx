import { DownloadIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export function ExportButton() {
  const t = useTranslations("settings");
  return (
    <Button
      render={
        <a download href="/api/export">
          <DownloadIcon />
          {t("exportButton")}
        </a>
      }
      variant="outline"
    />
  );
}
