import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { first } from "@/lib/explore";
import type { SearchParams } from "@/lib/explore";
import { emptyShirt } from "@/lib/shirt-form";
import type { ShirtValues } from "@/lib/shirt-form";
import { lookUpKit } from "@/server/catalog";
import { requireViewer } from "@/server/session";
import { AddShirt } from "./add-shirt";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shirt.add"))("title") };
}

/** A kit's page sends people here with its address, to start from its data: /add?kit=…&state=wishlist. */
async function fromKit(params: SearchParams, viewerId: string): Promise<ShirtValues | undefined> {
  const found = await lookUpKit(first(params.kit), viewerId);
  if (found === null || !("kit" in found)) {
    return undefined;
  }
  const { club, seasonStart, seasonEnd, kind, maker, sponsor, colors, pattern } = found.kit;
  return {
    ...emptyShirt,
    club: { ...club, kind: club.isNational ? "national" : "club" },
    season: String(seasonStart),
    isSingleYear: seasonStart === seasonEnd,
    kind,
    maker: maker ?? "",
    sponsor: sponsor ?? "",
    colors,
    pattern,
    state: first(params.state) === "wishlist" ? "wishlist" : "owned",
  };
}

export default async function AddPage({ searchParams }: PageProps<"/add">) {
  const params = await searchParams;
  const query = new URLSearchParams(
    Object.entries({ kit: first(params.kit), state: first(params.state) }).filter(([, value]) => value !== ""),
  ).toString();
  const viewer = await requireViewer(query === "" ? "/add" : `/add?${query}`);
  const prefill = await fromKit(params, viewer.id);
  return <AddShirt key={query} prefill={prefill} />;
}
