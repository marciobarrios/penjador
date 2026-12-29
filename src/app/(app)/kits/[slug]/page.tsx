import { ExternalLinkIcon, HeartIcon, PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Hung } from "@/components/shirt/hanger";
import { HungShirt } from "@/components/shirt/hung-shirt";
import { ART_RATIO, KitArt } from "@/components/shirt/kit-art";
import { ShirtGrid } from "@/components/shirt/shirt-grid";
import { PeopleList } from "@/components/social/people-list";
import { ReportDialog } from "@/components/social/report-dialog";
import { ShareButton } from "@/components/social/share-button";
import { Button } from "@/components/ui/button";
import { COLORS, seasonLabel } from "@/lib/domain";
import { loginHref } from "@/lib/login";
import { kitSearchUrl } from "@/lib/shirt";
import { crowdOf, lookUpKit } from "@/server/catalog";
import { getViewer } from "@/server/session";

async function load(params: Promise<{ slug: string }>) {
  const { slug } = await params;
  const viewer = await getViewer();
  const found = await lookUpKit(slug, viewer?.id ?? null);
  if (found === null) {
    notFound();
  }
  if ("mergedInto" in found) {
    permanentRedirect(`/kits/${found.mergedInto}`);
  }
  return { kit: found.kit, viewer };
}

export async function generateMetadata({ params }: PageProps<"/kits/[slug]">): Promise<Metadata> {
  const { kit } = await load(params);
  const kinds = await getTranslations("common.kind");
  return { title: `${kit.club.name} ${seasonLabel(kit.seasonStart, kit.seasonEnd)}, ${kinds(kit.kind).toLowerCase()}` };
}

export default async function KitPage({ params }: PageProps<"/kits/[slug]">) {
  const { kit, viewer } = await load(params);
  const [t, common, crowd] = await Promise.all([
    getTranslations("explore.kit"),
    getTranslations("common"),
    crowdOf(kit.id, viewer?.id ?? null),
  ]);
  const season = seasonLabel(kit.seasonStart, kit.seasonEnd);
  const path = `/kits/${kit.slug}`;
  const title = `${kit.club.name} ${season}`;
  const photo = crowd.shirts.find((shirt) => shirt.photo !== null);
  const owned = crowd.mine.find((shirt) => shirt.state === "owned");
  const wished = crowd.mine.find((shirt) => shirt.state === "wishlist");
  const addHref = (state: "owned" | "wishlist") => {
    const target = `/add?${new URLSearchParams({ kit: kit.slug, state })}`;
    return viewer === null ? loginHref(target) : target;
  };
  const facts: Array<[string, ReactNode]> = [
    [t("maker"), kit.maker],
    [t("sponsor"), kit.sponsor],
    [
      t("colors"),
      kit.colors.length === 0 ? null : (
        <span className="inline-flex flex-wrap items-center justify-end gap-x-3" key="colors">
          {kit.colors.map((color) => (
            <span className="inline-flex items-center gap-1.5" key={color}>
              <span
                aria-hidden="true"
                className="size-3.5 rounded-full border border-input"
                style={{ backgroundColor: COLORS[color] }}
              />
              {common(`color.${color}`)}
            </span>
          ))}
        </span>
      ),
    ],
    [t("pattern"), common(`pattern.${kit.pattern}`)],
  ];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-4 pt-4 sm:px-6">
      <div className="grid gap-10 lg:grid-cols-5">
        <div className="relative flex flex-col items-center lg:col-span-3">
          <div aria-hidden="true" className="rail-tube absolute inset-x-0 top-3" />
          <div className="hang-in rail-single w-full">
            {photo === undefined ? (
              <Hung from="drawing" ratio={ART_RATIO}>
                <KitArt
                  className="drop-shadow-md"
                  colors={kit.colors}
                  hanger
                  pattern={kit.pattern}
                  title={t("drawing", { club: kit.club.name, season, kind: common(`kind.${kit.kind}`).toLowerCase() })}
                />
              </Hung>
            ) : (
              <HungShirt eager shirt={photo} size="full" />
            )}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-2 lg:pt-16">
          <header className="flex flex-col gap-1">
            <h1 className="font-extrabold text-5xl leading-none">
              <Link className="underline-offset-4 hover:underline" href={`/clubs/${kit.club.slug}`}>
                {kit.club.name}
              </Link>{" "}
              <span className="tabular-nums">{season}</span>
            </h1>
            <p className="text-lg">{common(`kind.${kit.kind}`)}</p>
            {kit.isPending && <p className="text-muted-foreground text-sm">{t("pending")}</p>}
          </header>
          <dl className="divide-y">
            {facts
              .filter(([, value]) => value !== null)
              .map(([name, value]) => (
                <div className="flex justify-between gap-4 py-2" key={name}>
                  <dt className="text-muted-foreground">{name}</dt>
                  <dd className="text-end font-medium">{value}</dd>
                </div>
              ))}
          </dl>
          {(owned !== undefined || wished !== undefined) && (
            <p className="flex flex-wrap gap-3 text-sm">
              {[owned, wished].map(
                (mine) =>
                  mine !== undefined && (
                    <Link
                      className="rounded-md bg-flag px-2 py-1 font-semibold text-flag-foreground"
                      href={`/shirt/${mine.id}`}
                      key={mine.id}
                    >
                      {mine.state === "owned" ? t("youHave") : t("youWant")}
                    </Link>
                  ),
              )}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button render={<Link href={addHref("owned")} />}>
              <PlusIcon />
              {t("add")}
            </Button>
            <Button render={<Link href={addHref("wishlist")} />} variant="outline">
              <HeartIcon />
              {t("want")}
            </Button>
            <ShareButton path={path} title={title} />
          </div>
          <div className="flex flex-col items-start gap-1">
            <Button
              render={
                <a
                  href={kit.referenceUrl ?? kitSearchUrl(kit.club.name, season, kit.kind)}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <ExternalLinkIcon />
                  {t("search")}
                </a>
              }
              variant="ghost"
            />
            <ReportDialog id={String(kit.id)} path={path} type="kit" />
          </div>
        </div>
      </div>
      <section className="flex flex-col gap-4">
        <h2 className="font-extrabold text-3xl">{t("owners", { count: crowd.owners })}</h2>
        {crowd.shirts.length > 0 && <ShirtGrid shirts={crowd.shirts} showOwner />}
      </section>
      {crowd.wanted === 0 ? (
        <p className="text-muted-foreground">{t("wanted", { count: 0 })}</p>
      ) : (
        <section className="flex flex-col gap-4">
          <h2 className="font-extrabold text-3xl">{t("wanted", { count: crowd.wanted })}</h2>
          {crowd.wanters.length > 0 && <PeopleList people={crowd.wanters} />}
        </section>
      )}
    </div>
  );
}
