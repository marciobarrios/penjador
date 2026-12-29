import { CircleCheckIcon, CircleHelpIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Verdict as Value } from "@/lib/cross-check";

const looks = {
  confirmed: { icon: CircleCheckIcon, className: "text-success-foreground" },
  conflict: { icon: TriangleAlertIcon, className: "text-warning-foreground" },
  unknown: { icon: CircleHelpIcon, className: "text-muted-foreground" },
};

/** Whether the catalogue backs what the AI read. */
export function Verdict({ value }: { value: Value }) {
  const t = useTranslations("shirt.check");
  const { icon: Icon, className } = looks[value];
  return (
    <span className={`inline-flex items-center gap-1 font-normal text-xs ${className}`}>
      <Icon aria-hidden="true" className="size-3.5" />
      {t(value)}
    </span>
  );
}
