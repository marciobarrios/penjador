import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Stat } from "@/components/admin/stat";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { adminMetadata } from "@/server/admin/guard";
import { getPerson } from "@/server/admin/people";
import { requireAdmin } from "@/server/session";
import { PersonActions } from "./person-actions";

export const generateMetadata = (): Promise<Metadata> => adminMetadata("people");

const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export default async function PersonPage({ params }: PageProps<"/admin/people/[id]">) {
  const viewer = await requireAdmin();
  const { id } = await params;
  const person = UUID.test(id) ? await getPerson(id) : null;
  if (person === null) {
    notFound();
  }
  const [t, visibility, format] = await Promise.all([
    getTranslations("admin.person"),
    getTranslations("common.visibility"),
    getFormatter(),
  ]);
  const date = (value: Date) => format.dateTime(value, { dateStyle: "medium" });
  const numbers = [
    ["owned", person.owned],
    ["wishlist", person.wishlist],
    ["privateShirts", person.privateShirts],
    ["lists", person.lists],
    ["followers", person.followers],
    ["following", person.following],
    ["scans", person.scans],
    ["openReports", person.openReports],
  ] as const;
  const facts = [
    [t("email"), person.email],
    [t("joined"), date(person.createdAt)],
    [t("invite"), person.inviteCode ?? "–"],
    [t("profile"), visibility(person.visibility)],
    [t("cost"), format.number(person.costUsd, { style: "currency", currency: "USD", maximumFractionDigits: 4 })],
  ];
  return (
    <>
      <PageHeader
        description={
          <span className="flex flex-wrap items-center gap-2">
            @{person.username}
            {person.role !== "member" && <Badge variant="info">{t(person.role)}</Badge>}
            {person.suspendedAt !== null && (
              <Badge variant="error">{t("suspendedSince", { date: date(person.suspendedAt) })}</Badge>
            )}
          </span>
        }
        title={person.displayName}
      >
        {person.visibility === "public" && !person.isSuspended && (
          <Button render={<Link href={`/@${person.username}`} />} variant="outline">
            {t("openProfile")}
          </Button>
        )}
        {person.id !== viewer.id && person.role !== "superadmin" && (
          <PersonActions
            id={person.id}
            isSuspended={person.isSuspended}
            role={person.role}
            username={person.username}
          />
        )}
      </PageHeader>
      {person.id === viewer.id && <p className="text-muted-foreground">{t("yourself")}</p>}
      {person.bio !== "" && <p className="max-w-prose">{person.bio}</p>}
      <dl className="divide-y rounded-xl border bg-card">
        {facts.map(([label, value]) => (
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 px-4 py-3" key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-all">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {numbers.map(([key, value]) => (
          <Stat key={key} label={t(`numbers.${key}`)} value={format.number(value)} />
        ))}
      </div>
    </>
  );
}
