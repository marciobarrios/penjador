import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Collection } from "@/components/shirt/collection";
import { getProfile } from "@/server/profiles";
import { getViewer } from "@/server/session";
import { shirtsOf } from "@/server/shirts";

export async function generateMetadata({ params }: PageProps<"/u/[username]">): Promise<Metadata> {
  const { username } = await params;
  return { title: `@${username.toLowerCase()}` };
}

export default async function ProfilePage({ params }: PageProps<"/u/[username]">) {
  const { username } = await params;
  const viewer = await getViewer();
  const profile = await getProfile(username, viewer?.id ?? null);
  if (profile === null) {
    notFound();
  }
  const shirts = await shirtsOf(profile.id, viewer?.id ?? null);
  return (
    <div className="flex flex-col gap-4 pt-4">
      <header className="mx-auto flex w-full max-w-7xl flex-col gap-1 px-4 sm:px-6">
        <h1 className="font-extrabold text-5xl leading-none">{profile.displayName}</h1>
        <p className="text-muted-foreground">@{profile.username}</p>
        {profile.bio !== "" && <p className="max-w-prose pt-1">{profile.bio}</p>}
      </header>
      <Collection isOwn={viewer?.id === profile.id} shirts={shirts} />
    </div>
  );
}
