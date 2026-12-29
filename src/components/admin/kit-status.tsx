import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { KitStatus } from "@/server/admin/kits";

const variants = { pending: "warning", approved: "success", merged: "secondary" } as const;

export function KitStatusBadge({ status }: { status: KitStatus }) {
  const t = useTranslations("admin.kits.status");
  return <Badge variant={variants[status]}>{t(status)}</Badge>;
}
