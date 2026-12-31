import { SearchXIcon, ShirtIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/app/empty-state";
import { ColorFilter } from "@/components/explore/color-filter";
import { ExploreControls } from "@/components/explore/explore-controls";
import { KitCards } from "@/components/explore/kit-cards";
import { ShirtGrid } from "@/components/shirt/shirt-grid";
import { PeopleList } from "@/components/social/people-list";
import { Button } from "@/components/ui/button";
import { decodeCursor } from "@/lib/cursor";
import { exploreHref, first, isFiltered, parseFilters } from "@/lib/explore";
import { readSearch } from "@/lib/search";
import { kitsOfTheDay, searchKits } from "@/server/catalog";
import { searchClubs } from "@/server/clubs";
import { filterOptions, recentShirts, searchPeople } from "@/server/feed";
import { getViewer } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("explore"))("title") };
}

/** Kits shown at first, and how many more each time. */
const KITS = 24;

export default async function ExplorePage({ searchParams }: PageProps<"/explore">) {
  const params = await searchParams;
  const filters = parseFilters(params);
  const cursor = decodeCursor(first(params.cursor));
  const viewer = await getViewer();
  const viewerId = viewer?.id ?? null;
  // Clubs and collectors answer a search. Further pages are only about shirts.
  const isSearch = filters.q !== "" && cursor === null;
  const hasFilters = isFiltered(filters);
  const shown = Math.min(Math.max(Number.parseInt(first(params.kits), 10) || KITS, KITS), 480);
  const [t, options, page, clubs, people, foundKits] = await Promise.all([
    getTranslations("explore"),
    filterOptions(),
    recentShirts(viewerId, filters, cursor),
    isSearch ? searchClubs(readSearch(filters.q).words.join(" "), 6) : [],
    isSearch ? searchPeople(filters.q, viewerId) : [],
    // One more, to know whether there are.
    cursor === null ? (hasFilters ? searchKits(filters, viewerId, shown + 1) : kitsOfTheDay(viewerId, shown + 1)) : [],
  ]);
  const kits = foundKits.slice(0, shown);
  const more = new URL(exploreHref(filters), "http://localhost");
  more.searchParams.set("kits", String(shown + KITS));
  const hasFound = clubs.length > 0 || people.length > 0 || kits.length > 0;

  // What people have goes first, unless something was asked for.
  const catalogue = kits.length > 0 && (
    <Section title={hasFilters ? t("kits") : t("catalogue")}>
      <KitCards kits={kits} />
      {foundKits.length > shown && (
        <div className="flex justify-center pt-4">
          <Button render={<Link href={`/explore${more.search}`} scroll={false} />} variant="outline">
            {t("moreKits")}
          </Button>
        </div>
      )}
    </Section>
  );

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 pt-4 sm:px-6">
      <div className="flex flex-col gap-4">
        <h1 className="font-extrabold text-4xl sm:text-5xl">{t("title")}</h1>
        <ExploreControls filters={filters} options={options} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <ColorFilter filters={filters} />
          {hasFilters && (
            <Button render={<Link href="/explore" />} size="sm" variant="ghost">
              {t("filters.clear")}
            </Button>
          )}
        </div>
      </div>
      {clubs.length > 0 && (
        <Section title={t("clubs")}>
          <ul className="flex flex-wrap gap-2">
            {clubs.map((club) => (
              <li key={club.id}>
                <Button render={<Link href={`/clubs/${club.slug}`} />} variant="outline">
                  {club.name}
                </Button>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {people.length > 0 && (
        <Section title={t("collectors")}>
          <PeopleList people={people} />
        </Section>
      )}
      {hasFilters && catalogue}
      {(page.shirts.length > 0 || !hasFound) && (
        <Section title={hasFilters ? t("shirts") : t("recent")}>
          {page.shirts.length === 0 ? (
            hasFilters ? (
              <EmptyState description={t("emptyBody")} icon={SearchXIcon} title={t("emptyTitle")} />
            ) : (
              <EmptyState description={t("emptyAll")} icon={ShirtIcon} title={t("emptyTitle")} />
            )
          ) : (
            <ShirtGrid shirts={page.shirts} showOwner />
          )}
          {(page.next !== null || cursor !== null) && (
            <div className="flex justify-center gap-2 pt-4">
              {cursor !== null && (
                <Button render={<Link href={exploreHref(filters)} />} variant="ghost">
                  {t("newest")}
                </Button>
              )}
              {page.next !== null && (
                <Button render={<Link href={exploreHref(filters, {}, page.next)} />} variant="outline">
                  {t("more")}
                </Button>
              )}
            </div>
          )}
        </Section>
      )}
      {!hasFilters && catalogue}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-bold text-2xl">{title}</h2>
      {children}
    </section>
  );
}
