import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { KitStatusBadge } from "@/components/admin/kit-status";
import { Thumb } from "@/components/admin/thumb";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { seasonLabel } from "@/lib/domain";
import { adminMetadata } from "@/server/admin/guard";
import { getKit } from "@/server/admin/kits";
import type { KitSummary } from "@/server/admin/kits";
import { requireAdmin } from "@/server/session";
import { ApproveKit, MergeButton, MergeInto } from "./kit-actions";
import { KitForm } from "./kit-form";

export const generateMetadata = (): Promise<Metadata> => adminMetadata("catalogue");

/** Entries look alike in a list, so each also says what tells it apart. */
const details = (entry: KitSummary) => [entry.maker, entry.sponsor].filter(Boolean).join(", ");

export default async function KitPage({ params }: PageProps<"/admin/catalogue/[id]">) {
  const viewer = await requireAdmin();
  const id = Number((await params).id);
  const kit = Number.isInteger(id) && id > 0 && id < 2 ** 31 ? await getKit(id, viewer.id) : null;
  if (kit === null) {
    notFound();
  }
  const [t, list, kinds, format] = await Promise.all([
    getTranslations("admin.kit"),
    getTranslations("admin.kits"),
    getTranslations("common.kind"),
    getFormatter(),
  ]);
  const name = (entry: KitSummary) =>
    `${entry.clubName} ${seasonLabel(entry.seasonStart, entry.seasonEnd)} · ${kinds(entry.kind)}`;
  const self = { id: kit.id, name: name(kit), shirts: kit.shirts };
  return (
    <>
      <PageHeader
        description={
          <span className="flex flex-wrap items-center gap-2">
            {kinds(kit.kind)}
            <KitStatusBadge status={kit.status} />
          </span>
        }
        title={`${kit.clubName} ${seasonLabel(kit.seasonStart, kit.seasonEnd)}`}
      >
        <Button render={<Link href={`/admin/clubs/${kit.clubId}`} />} variant="outline">
          {t("openClub")}
        </Button>
        {kit.status === "pending" && <ApproveKit id={kit.id} />}
      </PageHeader>
      {kit.mergedInto !== null && (
        <p className="rounded-xl border bg-card p-4">
          {t.rich("mergedInto", {
            link: (chunks) => (
              <Link className="font-medium underline underline-offset-4" href={`/admin/catalogue/${kit.mergedInto}`}>
                {chunks}
              </Link>
            ),
          })}
        </p>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-5">
        {kit.status !== "merged" && (
          <div className="min-w-0 lg:col-span-3">
            <KitForm key={`${kit.id}-${kit.seasonStart}-${kit.kind}-${kit.maker}`} kit={kit} />
          </div>
        )}
        <section className="flex min-w-0 flex-col gap-3 lg:col-span-2">
          <h2 className="font-extrabold text-2xl">{t("shirts", { count: kit.shirts })}</h2>
          {kit.examples.length > 0 && (
            <ul className="divide-y rounded-xl border bg-card">
              {kit.examples.map((shirt) => (
                <li className="flex items-center gap-3 p-3" key={shirt.id}>
                  <Thumb alt={name(kit)} photo={shirt.photo} />
                  <div className="min-w-0">
                    <p className="truncate font-medium">@{shirt.owner}</p>
                    {shirt.isVisible ? (
                      <Link className="text-sm underline underline-offset-4" href={`/shirt/${shirt.id}`}>
                        {t("openShirt")}
                      </Link>
                    ) : (
                      <p className="text-muted-foreground text-sm">{t("privateShirt")}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="text-muted-foreground text-sm">
            {t("created", {
              date: format.dateTime(kit.createdAt, { dateStyle: "medium" }),
              person: kit.createdBy === null ? t("catalogue") : `@${kit.createdBy.username}`,
            })}
          </p>
          {kit.referenceUrl !== null && (
            <a className="w-fit text-sm underline underline-offset-4" href={kit.referenceUrl} rel="noreferrer">
              {t("openReference")}
            </a>
          )}
        </section>
      </div>
      {kit.status !== "merged" && (
        <section className="flex flex-col gap-3">
          <h2 className="font-extrabold text-2xl">{t("duplicates")}</h2>
          {kit.duplicates.length === 0 ? (
            <p className="text-muted-foreground">{t("noDuplicates")}</p>
          ) : (
            <ul className="divide-y rounded-xl border bg-card">
              {kit.duplicates.map((other) => (
                <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4" key={other.id}>
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <Link
                        className="font-medium underline-offset-4 hover:underline"
                        href={`/admin/catalogue/${other.id}`}
                      >
                        {name(other)}
                      </Link>
                      <KitStatusBadge status={other.status} />
                    </span>
                    <span className="text-muted-foreground text-sm">
                      {[details(other), list("shirtCount", { count: other.shirts })].filter(Boolean).join(" · ")}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <MergeButton
                      label={t("mergeThat")}
                      source={{ id: other.id, name: name(other), shirts: other.shirts }}
                      target={self}
                    />
                    <MergeButton label={t("mergeThis")} source={self} target={{ id: other.id, name: name(other) }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          {kit.siblings.length > 0 && (
            <MergeInto
              source={self}
              targets={kit.siblings.map((other) => ({
                id: other.id,
                name: [name(other), details(other)].filter(Boolean).join(" · "),
              }))}
            />
          )}
        </section>
      )}
    </>
  );
}
