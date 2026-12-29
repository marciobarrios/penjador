import { LockIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { seasonLabel } from "@/lib/domain";
import type { ShirtCard } from "@/lib/shirt";
import { cn } from "@/lib/utils";

/** What a shirt is, written on the woven label at its neck. */
export function NeckLabel({
  shirt,
  className,
}: {
  shirt: Pick<ShirtCard, "club" | "kit" | "visibility">;
  className?: string;
}) {
  const t = useTranslations("common.kind");
  const rail = useTranslations("shirt.rail");
  const { club, kit, visibility } = shirt;
  return (
    <span
      className={cn("woven flex min-w-0 max-w-full flex-col items-center rounded-xs px-4 py-2 text-center", className)}
    >
      <span className="line-clamp-2 font-bold font-heading text-xl leading-tight">{club.name}</span>
      <span className="flex items-center gap-1.5 text-sm tabular-nums opacity-85">
        {seasonLabel(kit.seasonStart, kit.seasonEnd)} · {t(kit.kind)}
        {visibility === "private" && <LockIcon aria-label={rail("private")} className="size-3.5" role="img" />}
      </span>
    </span>
  );
}
