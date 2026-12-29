import { BellIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { NavLink } from "./nav-link";

export async function ActivityLink({ className }: { className?: string }) {
  const t = await getTranslations("common.nav");
  return (
    <NavLink className={className} href="/activity">
      <BellIcon aria-label={t("activity")} className="size-5" role="img" />
    </NavLink>
  );
}
