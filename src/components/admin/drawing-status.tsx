import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { DrawingStatus } from "@/lib/drawing";

const variants = { pending: "warning", changes: "error", approved: "success" } as const;

export function DrawingStatusBadge({ status, isAutomatic }: { status: DrawingStatus; isAutomatic: boolean }) {
  const t = useTranslations("admin.drawings.status");
  return <Badge variant={isAutomatic ? "info" : variants[status]}>{t(isAutomatic ? "automatic" : status)}</Badge>;
}
