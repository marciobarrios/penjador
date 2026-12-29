import { useTranslations } from "next-intl";
import type { Badge } from "@/lib/badges";
import { Patch } from "./patch";

/** Earned patches for everyone. Their owner also sees the ones still to earn and how far they are. */
export function BadgeShelf({ badges, isOwn }: { badges: ReadonlyArray<Badge>; isOwn: boolean }) {
  const t = useTranslations("badges");
  const earned = badges.filter((badge) => badge.isEarned);
  const pending = badges
    .filter((badge) => !badge.isEarned)
    .toSorted((a, b) => b.progress / b.goal - a.progress / a.goal);

  return (
    <div className="flex flex-col gap-6">
      {earned.length === 0 ? (
        !isOwn && <p className="text-muted-foreground">{t("none")}</p>
      ) : (
        <ul className="flex flex-wrap gap-x-4 gap-y-5">
          {earned.map((badge) => (
            <li className="flex w-28 flex-col items-center gap-2 text-center" key={badge.id}>
              <Patch id={badge.id} isEarned />
              <span className="flex flex-col">
                <span className="font-semibold leading-tight">{t(`${badge.id}.name`)}</span>
                <span className="sr-only">{t(`${badge.id}.how`)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {isOwn && pending.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="font-bold text-lg text-muted-foreground">{t("hidden")}</h3>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pending.map((badge) => (
              <li className="flex items-center gap-3 rounded-xl border bg-card p-3" key={badge.id}>
                <Patch className="size-16" id={badge.id} isEarned={false} />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="font-semibold leading-tight">{t(`${badge.id}.name`)}</span>
                  <span className="text-muted-foreground text-sm leading-snug">{t(`${badge.id}.how`)}</span>
                  {badge.goal > 1 && (
                    <span className="flex items-center gap-2">
                      <span aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                        <span
                          className="block h-full rounded-full bg-primary"
                          style={{ width: `${(badge.progress / badge.goal) * 100}%` }}
                        />
                      </span>
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {t("progress", { progress: badge.progress, goal: badge.goal })}
                      </span>
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
