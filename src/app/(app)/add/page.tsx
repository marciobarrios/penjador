import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { KitCards } from "@/components/explore/kit-cards";
import type { KitSummary } from "@/lib/catalog";
import { first, noFilters } from "@/lib/explore";
import { readSearch } from "@/lib/search";
import { emptyShirt } from "@/lib/shirt-form";
import type { ShirtValues } from "@/lib/shirt-form";
import { lookUpKit, searchKits } from "@/server/catalog";
import { searchClubs } from "@/server/clubs";
import { requireViewer } from "@/server/session";
import { AddShirt } from "./add-shirt";
import type { Search } from "./add-shirt";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shirt.add"))("title") };
}

const LIMIT = 24;

function fromKit(kit: KitSummary, state: string): ShirtValues {
  const { club, seasonStart, seasonEnd, kind, maker, sponsor, colors, pattern } = kit;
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
    state: state === "wishlist" ? "wishlist" : "owned",
  };
}

/** The catalogue's answer to a search. Without a match, the rest of what it has under those words. */
async function look(q: string, viewerId: string): Promise<Search> {
  const { words, year, season, kind } = readSearch(q);
  const name = words.join(" ");
  const [t, exact, [club = null]] = await Promise.all([
    getTranslations("shirt.add"),
    searchKits({ ...noFilters, q }, viewerId, LIMIT),
    searchClubs(name, 1),
  ]);
  const hasFound = exact.length > 0;
  const kits = hasFound || name === "" ? exact : await searchKits({ ...noFilters, q: name }, viewerId, LIMIT);
  const start = season ?? year;
  return {
    q,
    hasFound,
    guess: {
      ...emptyShirt,
      club,
      season: start === null ? "" : String(start),
      isSingleYear: club?.kind === "national",
      kind: kind ?? "home",
    },
    results: (
      <section aria-live="polite" className="flex flex-col gap-4">
        <h2 className="font-bold text-2xl">{hasFound ? t("found") : t("missing", { q })}</h2>
        {!hasFound && kits.length > 0 && <p className="text-muted-foreground">{t("near")}</p>}
        {kits.length > 0 && (
          <KitCards hrefOf={({ slug }) => `/add?${new URLSearchParams({ kit: slug })}`} isNarrow kits={kits} />
        )}
      </section>
    ),
  };
}

/** Kits send people here to start from their data, /add?kit=…&state=wishlist, and the search box, /add?q=… */
export default async function AddPage({ searchParams }: PageProps<"/add">) {
  const params = await searchParams;
  const asked = { kit: first(params.kit), state: first(params.state), q: first(params.q).trim().slice(0, 80) };
  const query = new URLSearchParams(Object.entries(asked).filter(([, value]) => value !== "")).toString();
  const viewer = await requireViewer(query === "" ? "/add" : `/add?${query}`);
  const found = asked.kit === "" ? null : await lookUpKit(asked.kit, viewer.id);
  if (found !== null && "kit" in found) {
    return <AddShirt drawing={found.kit.drawing} key={query} prefill={fromKit(found.kit, asked.state)} />;
  }
  return <AddShirt key={query} search={asked.q === "" ? undefined : await look(asked.q, viewer.id)} />;
}
