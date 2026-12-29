import { BellIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/app/empty-state";
import { ActivityFeed } from "@/components/social/activity-feed";
import { Button } from "@/components/ui/button";
import { activityOf } from "@/server/activity";
import { requireViewer } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("social.activity"))("title") };
}

export default async function ActivityPage() {
  const viewer = await requireViewer("/activity");
  const [t, events] = await Promise.all([getTranslations("social.activity"), activityOf(viewer.id)]);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 pt-4 sm:px-6">
      <h1 className="font-extrabold text-4xl sm:text-5xl">{t("title")}</h1>
      {events.length === 0 ? (
        <EmptyState description={t("emptyBody")} icon={BellIcon} title={t("emptyTitle")}>
          <Button render={<Link href="/explore" />} variant="outline">
            {t("find")}
          </Button>
        </EmptyState>
      ) : (
        <ActivityFeed events={events} />
      )}
    </div>
  );
}
