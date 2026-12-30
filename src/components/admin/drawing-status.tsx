import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { DrawingStatus } from "@/lib/drawing";

const variants = { pending: "warning", changes: "error", approved: "success" } as const;

export function DrawingStatusBadge({ status }: { status: DrawingStatus }) {
  const t = useTranslations("admin.drawings.status");
  return <Badge variant={variants[status]}>{t(status)}</Badge>;
}
