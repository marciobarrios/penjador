import { ExternalLinkIcon, PencilIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { z } from "zod";
import { AddToList } from "@/components/lists/add-to-list";
import { NeckLabel } from "@/components/shirt/neck-label";
import { LikeButton } from "@/components/social/like-button";
import { ReportDialog } from "@/components/social/report-dialog";
import { ShareButton } from "@/components/social/share-button";
import { HungShirt } from "@/components/shirt/hung-shirt";
import { ShirtImage } from "@/components/shirt/shirt-image";
import { Button } from "@/components/ui/button";
import { seasonLabel } from "@/lib/domain";
import { kitSearchUrl, photoUrl } from "@/lib/shirt";
import { listChoices } from "@/server/lists";
import { getViewer } from "@/server/session";
import { getShirt } from "@/server/shirts";

type Fact = [string, ReactNode];

const isKnown = ([, value]: Fact) => value !== null && value !== undefined && value !== "";

async function load(params: Promise<{ id: string }>) {
  const { id } = await params;
  const viewer = await getViewer();
  const shirt = z.uuid().safeParse(id).success ? await getShirt(id, viewer?.id ?? null) : null;
  return shirt === null ? notFound() : { shirt, viewer };
}

export async function generateMetadata({ params }: PageProps<"/shirt/[id]">): Promise<Metadata> {
  const { shirt } = await load(params);
  const common = await getTranslations("common.kind");
  const title = `${shirt.club.name} ${seasonLabel(shirt.kit.seasonStart, shirt.kit.seasonEnd)}`;
  const description = [common(shirt.kit.kind), shirt.kit.maker, shirt.kit.sponsor, `@${shirt.owner.username}`]
    .filter(Boolean)
    .join(" · ");
  return { title, description, openGraph: { title, description } };
}

export default async function ShirtPage({ params }: PageProps<"/shirt/[id]">) {
  const { shirt, viewer } = await load(params);
  const [t, common, format, lists] = await Promise.all([
    getTranslations("shirt"),
    getTranslations("common"),
    getFormatter(),
    viewer === null ? [] : listChoices(viewer.id, shirt.id),
  ]);
  const { kit, club, purchase } = shirt;
  const season = seasonLabel(kit.seasonStart, kit.seasonEnd);
  const isOwn = viewer?.id === shirt.ownerId;
  const facts: Array<Fact> = [
    [t("form.kind"), common(`kind.${kit.kind}`)],
    [t("form.maker"), kit.maker],
    [t("form.sponsor"), kit.sponsor],
    [t("form.player"), [shirt.player, shirt.number].filter(Boolean).join(" · ")],
    [t("form.size"), shirt.size],
    [t("form.condition"), shirt.condition === null ? null : common(`condition.${shirt.condition}`)],
    [t("form.version"), shirt.version === null ? null : common(`version.${shirt.version}`)],
    [t("form.signed"), shirt.isSigned ? "✓" : null],
    [t("form.limited"), shirt.isLimited ? "✓" : null],
    [t("form.longSleeves"), shirt.longSleeves ? "✓" : null],
    [t("form.labelCode"), shirt.labelCode],
  ];
  const owned: Array<Fact> = [
    [
      t("detail.paid"),
      purchase === null || purchase.priceCents === null
        ? null
        : format.number(purchase.priceCents / 100, { style: "currency", currency: purchase.currency }),
    ],
    [
      t("detail.bought"),
      purchase === null || purchase.boughtOn === null
        ? null
        : format.dateTime(new Date(purchase.boughtOn), { dateStyle: "long" }),
    ],
  ];

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 pt-4 sm:px-6 lg:grid-cols-5">
      <div className="relative flex flex-col items-center lg:col-span-3">
        {shirt.photo === null && kit.drawing === null ? (
          <>
            <div aria-hidden="true" className="rail-tube absolute inset-x-0 top-3" />
            <div className="rail-single hang-in w-full">
              <HungShirt shirt={shirt} />
            </div>
          </>
        ) : (
          <ShirtImage eager shirt={shirt} size="full" />
        )}
        <NeckLabel className="relative -mt-4" shirt={shirt} />
      </div>
      <div className="flex min-w-0 flex-col gap-6 lg:col-span-2 lg:pt-16">
        <header className="flex flex-col gap-1">
          <h1 className="font-extrabold text-5xl leading-none">
            <Link className="underline-offset-4 hover:underline" href={`/clubs/${club.slug}`}>
              {club.name}
            </Link>{" "}
            <span className="tabular-nums">{season}</span>
          </h1>
          <p className="text-muted-foreground">
            {t.rich("detail.byLink", {
              name: shirt.owner.displayName,
              link: (chunks) => (
                <Link
                  className="font-medium text-foreground underline-offset-4 hover:underline"
                  href={`/@${shirt.owner.username}`}
                >
                  {chunks}
                </Link>
              ),
            })}
          </p>
        </header>
        <Facts facts={facts.filter(isKnown)} />
        {shirt.notes !== "" && <p className="max-w-prose whitespace-pre-line">{shirt.notes}</p>}
        {isOwn && owned.some(isKnown) && (
          <section className="flex flex-col gap-2 rounded-lg border bg-card p-4">
            <h2 className="font-bold text-xl">{t("detail.yours")}</h2>
            <Facts facts={owned.filter(isKnown)} />
          </section>
        )}
        {shirt.kitStatus === "pending" && <p className="text-muted-foreground text-sm">{t("detail.pending")}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <LikeButton
            isLiked={shirt.likedByViewer}
            likes={shirt.likes}
            shirtId={shirt.id}
            size="default"
            variant="outline"
          />
          <AddToList lists={lists} shirtId={shirt.id} />
          <ShareButton path={`/shirt/${shirt.id}`} title={`${club.name} ${season}`} />
        </div>
        <div className="flex flex-wrap gap-2">
          {isOwn && (
            <Button render={<Link href={`/shirt/${shirt.id}/edit`} />}>
              <PencilIcon />
              {common("actions.edit")}
            </Button>
          )}
          <Button render={<Link href={`/kits/${kit.slug}`} />} variant="outline">
            {t("detail.kit")}
          </Button>
          <Button
            render={
              <a
                href={shirt.referenceUrl ?? kitSearchUrl(club.name, season, kit.kind)}
                rel="noopener noreferrer"
                target="_blank"
              >
                <ExternalLinkIcon />
                {t("detail.search")}
              </a>
            }
            variant="outline"
          />
        </div>
        {!isOwn && (
          <div>
            <ReportDialog id={shirt.id} path={`/shirt/${shirt.id}`} type="shirt" />
          </div>
        )}
        {shirt.photos.length > 1 && (
          <section className="flex flex-col gap-3">
            <h2 className="font-bold text-2xl">{t("detail.photos")}</h2>
            <ul className="grid grid-cols-3 gap-3">
              {shirt.photos.map((photo) => (
                <li key={photo.id}>
                  <a className="flex flex-col gap-1 text-sm" href={photoUrl(photo.id, "full")}>
                    {/* oxlint-disable-next-line nextjs/no-img-element -- some are private, and already in the right size */}
                    <img
                      alt=""
                      className="aspect-square w-full rounded-lg object-cover"
                      height={photo.height}
                      loading="lazy"
                      src={photoUrl(photo.id, "card")}
                      width={photo.width}
                    />
                    {t(`photo.kind.${photo.kind}`)}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function Facts({ facts }: { facts: ReadonlyArray<Fact> }) {
  return (
    <dl className="divide-y">
      {facts.map(([name, value]) => (
        <div className="flex justify-between gap-4 py-2" key={name}>
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="text-end font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
