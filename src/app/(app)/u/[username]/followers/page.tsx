import type { Metadata } from "next";
import { PeoplePage, peopleTitle } from "../people-page";

export async function generateMetadata({ params }: PageProps<"/u/[username]/followers">): Promise<Metadata> {
  return { title: await peopleTitle(params, "followers") };
}

export default function FollowersPage({ params }: PageProps<"/u/[username]/followers">) {
  return <PeoplePage params={params} side="followers" />;
}
