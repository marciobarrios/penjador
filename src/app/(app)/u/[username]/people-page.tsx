import { ArrowLeftIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/app/empty-state";
import { PeopleList } from "@/components/social/people-list";
import { Button } from "@/components/ui/button";
import { getProfile } from "@/server/profiles";
import { getViewer } from "@/server/session";
import { peopleAround } from "@/server/social";

async function load(params: Promise<{ username: string }>) {
  const { username } = await params;
  const viewer = await getViewer();
  const profile = await getProfile(username, viewer?.id ?? null);
  return profile === null ? notFound() : { profile, viewer };
}

export async function peopleTitle(params: Promise<{ username: string }>, side: "followers" | "following") {
  const [{ profile }, t] = await Promise.all([load(params), getTranslations("social.people")]);
  return t(side, { name: profile.displayName });
}

export async function PeoplePage({
  params,
  side,
}: {
  params: Promise<{ username: string }>;
  side: "followers" | "following";
}) {
  const { profile, viewer } = await load(params);
  const [t, people] = await Promise.all([
    getTranslations("social.people"),
    peopleAround(profile.id, side, viewer?.id ?? null),
  ]);
  const isFollowers = side === "followers";
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-4 sm:px-6">
      <div className="flex flex-col items-start gap-2">
        <Button render={<Link href={`/@${profile.username}`} />} size="sm" variant="ghost">
          <ArrowLeftIcon />
          {t("back")}
        </Button>
        <h1 className="font-extrabold text-4xl">{t(side, { name: profile.displayName })}</h1>
      </div>
      {people.length === 0 ? (
        <EmptyState
          description={isFollowers ? t("noFollowersBody") : t("noFollowingBody")}
          icon={UsersIcon}
          title={isFollowers ? t("noFollowers") : t("noFollowing")}
        />
      ) : (
        <PeopleList people={people} />
      )}
    </div>
  );
}
