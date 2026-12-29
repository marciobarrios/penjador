import type { Metadata } from "next";
import { PeoplePage, peopleTitle } from "../people-page";

export async function generateMetadata({ params }: PageProps<"/u/[username]/following">): Promise<Metadata> {
  return { title: await peopleTitle(params, "following") };
}

export default function FollowingPage({ params }: PageProps<"/u/[username]/following">) {
  return <PeoplePage params={params} side="following" />;
}
