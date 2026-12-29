import { BellIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { unreadCount } from "@/server/activity";
import { getViewer } from "@/server/session";
import { NavLink } from "./nav-link";

export async function ActivityLink({ className }: { className?: string }) {
  const [t, social, viewer] = await Promise.all([
    getTranslations("common.nav"),
    getTranslations("social.activity"),
    getViewer(),
  ]);
  const unread = viewer === null ? 0 : await unreadCount(viewer.id);
  return (
    <NavLink className={className} href="/activity">
      <span className="relative flex p-1">
        <BellIcon aria-label={t("activity")} className="size-5" role="img" />
        {unread > 0 && (
          <span className="absolute -end-1.5 -top-1 min-w-4 rounded-full bg-flag px-1 text-center font-semibold text-flag-foreground text-xs tabular-nums leading-4">
            <span aria-hidden="true">{unread > 9 ? "9+" : unread}</span>
            <span className="sr-only">{social("unread", { count: unread })}</span>
          </span>
        )}
      </span>
    </NavLink>
  );
}
