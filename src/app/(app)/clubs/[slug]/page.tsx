import { ExternalLinkIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { KitCards } from "@/components/explore/kit-cards";
import { Timeline } from "@/components/explore/timeline";
import { ShirtGrid } from "@/components/shirt/shirt-grid";
import { Button } from "@/components/ui/button";
import type { KitSummary } from "@/lib/catalog";
import { countryName } from "@/lib/country";
import { decodeCursor } from "@/lib/cursor";
import { COLORS, seasonLabel } from "@/lib/domain";
import { first, parseFilters } from "@/lib/explore";
import { clubKits, clubPeriods, getClub } from "@/server/catalog";
import { recentShirts } from "@/server/feed";
import { getViewer } from "@/server/session";

async function load(params: Promise<{ slug: string }>) {
  const { slug } = await params;
  return (await getClub(slug)) ?? notFound();
}

export async function generateMetadata({ params }: PageProps<"/clubs/[slug]">): Promise<Metadata> {
  return { title: (await load(params)).name };
}

export default async function ClubPage({ params, searchParams }: PageProps<"/clubs/[slug]">) {
  const club = await load(params);
  const cursor = decodeCursor(first((await searchParams).cursor));
  const viewer = await getViewer();
  const viewerId = viewer?.id ?? null;
  const [t, explore, locale, kits, periods, page] = await Promise.all([
    getTranslations("explore.club"),
    getTranslations("explore"),
    getLocale(),
    clubKits(club.id, viewerId),
    clubPeriods(club.id),
    recentShirts(viewerId, parseFilters({}), cursor, club.id),
  ]);
  const seasons = new Map<string, Array<KitSummary>>();
  for (const kit of kits) {
    const season = seasonLabel(kit.seasonStart, kit.seasonEnd);
    seasons.set(season, [...(seasons.get(season) ?? []), kit]);
  }
  const facts = [
    club.isNational ? t("national") : countryName(club.country, locale),
    club.founded === null ? "" : t("founded", { year: String(club.founded) }),
  ].filter(Boolean);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 pt-4 sm:px-6">
      <header className="flex flex-col gap-3">
        {club.colors.length > 0 && (
          <span aria-hidden="true" className="flex h-3 w-24 overflow-hidden rounded-full border border-input">
            {club.colors.map((color) => (
              <span className="flex-1" key={color} style={{ backgroundColor: COLORS[color] }} />
            ))}
          </span>
        )}
        <h1 className="font-extrabold text-5xl leading-none sm:text-7xl">{club.name}</h1>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
          <span>{facts.join(" · ")}</span>
          {club.wikipediaUrl !== null && (
            <a
              className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-foreground"
              href={club.wikipediaUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              {t("wikipedia")}
              <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
            </a>
          )}
        </p>
      </header>
      {periods.length > 0 && (
        <section className="flex flex-col gap-4">
          <div>
            <h2 className="font-extrabold text-3xl">{t("timeline")}</h2>
            <p className="text-muted-foreground">{t("timelineBody")}</p>
          </div>
          <Timeline periods={periods} />
        </section>
      )}
      <section className="flex flex-col gap-4">
        <h2 className="font-extrabold text-3xl">{t("kits")}</h2>
        {kits.length === 0 ? (
          <p className="text-muted-foreground">{t("noKits")}</p>
        ) : (
          <ol className="flex flex-col divide-y">
            {[...seasons].map(([season, ofSeason]) => (
              <li className="grid gap-3 py-4 sm:grid-cols-6" key={season}>
                <h3 className="font-bold text-2xl tabular-nums">{season}</h3>
                <div className="sm:col-span-5">
                  <KitCards kits={ofSeason} showClub={false} />
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
      <section className="flex flex-col gap-4">
        <h2 className="font-extrabold text-3xl">{t("shirts")}</h2>
        {page.shirts.length === 0 ? (
          <p className="text-muted-foreground">{t("noShirts")}</p>
        ) : (
          <ShirtGrid shirts={page.shirts} showOwner />
        )}
        {(page.next !== null || cursor !== null) && (
          <div className="flex justify-center gap-2 pt-4">
            {cursor !== null && (
              <Button render={<Link href={`/clubs/${club.slug}`} />} variant="ghost">
                {explore("newest")}
              </Button>
            )}
            {page.next !== null && (
              <Button render={<Link href={`/clubs/${club.slug}?cursor=${page.next}`} />} variant="outline">
                {explore("more")}
              </Button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
