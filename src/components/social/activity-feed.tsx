"use client";

import { BrushIcon, HeartIcon, ShirtIcon, UserPlusIcon } from "lucide-react";
import Link from "next/link";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { markActivitySeen } from "@/actions/social";
import type { ActivityEvent } from "@/lib/activity";
import { seasonLabel } from "@/lib/domain";
import { cn } from "@/lib/utils";

const ICONS = { follow: UserPlusIcon, like: HeartIcon, shirt: ShirtIcon, drawing: BrushIcon };

/** What is new, newest first. Opening it marks everything as seen. */
export function ActivityFeed({ events }: { events: ReadonlyArray<ActivityEvent> }) {
  const t = useTranslations("social.activity");
  const format = useFormatter();
  const now = useNow();
  // Kept as it was on arrival: marking it as seen refreshes the page, and the new ones must stay marked.
  const [shown] = useState(events);
  const hasNew = events.some((event) => event.isNew);

  useEffect(() => {
    if (hasNew) {
      void markActivitySeen();
    }
  }, [hasNew]);

  return (
    <ul className="flex flex-col divide-y rounded-xl border bg-card">
      {shown.map((event) => {
        const Icon = ICONS[event.type];
        const { shirt } = event;
        const who = (chunks: ReactNode) => (
          <Link className="font-semibold underline-offset-4 hover:underline" href={`/@${event.actor?.username}`}>
            {chunks}
          </Link>
        );
        const what = (chunks: ReactNode) => (
          <Link className="font-medium underline underline-offset-4" href={`/shirt/${shirt?.id}`}>
            {chunks}
          </Link>
        );
        return (
          <li
            className="flex items-start gap-3 p-4"
            key={`${event.type}-${event.actor?.username ?? ""}-${shirt?.id ?? ""}-${new Date(event.at).getTime()}`}
          >
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-full",
                event.isNew ? "bg-flag text-flag-foreground" : "bg-secondary text-muted-foreground",
              )}
            >
              <Icon aria-hidden="true" className="size-4" />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span>
                {t.rich(event.type, {
                  name: event.actor?.displayName ?? "",
                  shirt: shirt === null ? "" : `${shirt.club} ${seasonLabel(shirt.seasonStart, shirt.seasonEnd)}`,
                  who,
                  what,
                })}
              </span>
              {/* The server and the browser count from different moments, so "7 seconds ago" may differ. */}
              <span className="text-muted-foreground text-sm">
                <time dateTime={new Date(event.at).toISOString()} suppressHydrationWarning>
                  {format.relativeTime(new Date(event.at), now)}
                </time>
                {event.isNew && <span className="sr-only"> · {t("new")}</span>}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
