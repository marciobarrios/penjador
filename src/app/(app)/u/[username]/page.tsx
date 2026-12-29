import { PencilIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { BadgeShelf } from "@/components/badges/badge-shelf";
import { ListCards } from "@/components/lists/list-cards";
import { Collection } from "@/components/shirt/collection";
import { FollowButton } from "@/components/social/follow-button";
import { ReportDialog } from "@/components/social/report-dialog";
import { ShareButton } from "@/components/social/share-button";
import { Button } from "@/components/ui/button";
import { badgesFor } from "@/lib/badges";
import { badgeFacts } from "@/server/badges";
import { listsOf } from "@/server/lists";
import { getProfile } from "@/server/profiles";
import { getViewer } from "@/server/session";
import { shirtsOf } from "@/server/shirts";
import { followInfo } from "@/server/social";

const strong = (chunks: ReactNode) => <strong className="font-bold text-foreground tabular-nums">{chunks}</strong>;

async function load(params: Promise<{ username: string }>) {
  const { username } = await params;
  const viewer = await getViewer();
  const profile = await getProfile(username, viewer?.id ?? null);
  return profile === null ? notFound() : { profile, viewer };
}

export async function generateMetadata({ params }: PageProps<"/u/[username]">): Promise<Metadata> {
  const { profile } = await load(params);
  const title = `${profile.displayName} (@${profile.username})`;
  const description = profile.bio === "" ? undefined : profile.bio;
  return { title, description, openGraph: { title, description } };
}

export default async function ProfilePage({ params }: PageProps<"/u/[username]">) {
  const { profile, viewer } = await load(params);
  const viewerId = viewer?.id ?? null;
  const isOwn = viewerId === profile.id;
  const [t, shirts, follows, lists, facts] = await Promise.all([
    getTranslations("social.profile"),
    shirtsOf(profile.id, viewerId),
    followInfo(profile.id, viewerId),
    listsOf(profile.id, viewerId),
    badgeFacts(profile.id, viewerId),
  ]);
  const badges = badgesFor(facts);
  const path = `/@${profile.username}`;
  const owned = shirts.filter((shirt) => shirt.state === "owned").length;

  return (
    <div className="flex flex-col gap-6 pt-4">
      <header className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 sm:px-6 md:flex-row md:items-end md:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <div>
            <h1 className="font-extrabold text-5xl leading-none">{profile.displayName}</h1>
            <p className="text-muted-foreground">@{profile.username}</p>
          </div>
          {profile.bio !== "" && <p className="max-w-prose whitespace-pre-line">{profile.bio}</p>}
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
            <li>{t.rich("shirts", { count: owned, b: strong })}</li>
            <li>
              <Link className="underline-offset-4 hover:underline" href={`${path}/followers`}>
                {t.rich("followers", { count: follows.followers, b: strong })}
              </Link>
            </li>
            <li>
              <Link className="underline-offset-4 hover:underline" href={`${path}/following`}>
                {t.rich("following", { count: follows.following, b: strong })}
              </Link>
            </li>
          </ul>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {isOwn ? (
            <Button render={<Link href="/settings" />} variant="outline">
              <PencilIcon />
              {t("edit")}
            </Button>
          ) : (
            <FollowButton isFollowing={follows.isFollowing} username={profile.username} />
          )}
          <ShareButton path={path} title={profile.displayName} />
          {!isOwn && <ReportDialog id={profile.id} path={path} type="profile" />}
        </div>
        {isOwn && profile.visibility === "private" && (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm md:hidden">{t("private")}</p>
        )}
      </header>
      {isOwn && profile.visibility === "private" && (
        <p className="mx-auto hidden w-full max-w-7xl px-6 text-muted-foreground text-sm md:block">{t("private")}</p>
      )}
      <Collection isOwn={isOwn} shirts={shirts} />
      {lists.length > 0 && (
        <section className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 pt-6 sm:px-6">
          <h2 className="font-extrabold text-3xl">{t("lists")}</h2>
          <ListCards lists={lists} />
        </section>
      )}
      <section className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 pt-6 sm:px-6">
        <h2 className="font-extrabold text-3xl">{t("badges")}</h2>
        <BadgeShelf badges={badges} isOwn={isOwn} />
      </section>
    </div>
  );
}
