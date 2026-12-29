import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { getClub } from "@/server/admin/clubs";
import { adminMetadata } from "@/server/admin/guard";
import { requireAdmin } from "@/server/session";
import { EditClub } from "./edit-club";
import { Periods } from "./periods";

export const generateMetadata = (): Promise<Metadata> => adminMetadata("clubs");

export default async function ClubPage({ params }: PageProps<"/admin/clubs/[id]">) {
  await requireAdmin();
  const id = Number((await params).id);
  const club = Number.isInteger(id) && id > 0 && id < 2 ** 31 ? await getClub(id) : null;
  if (club === null) {
    notFound();
  }
  const t = await getTranslations("admin.clubs");
  return (
    <>
      <PageHeader description={t("kitCount", { count: club.kits })} title={club.name}>
        <Button render={<Link href={`/admin/catalogue?q=${encodeURIComponent(club.name)}`} />} variant="outline">
          {t("openKits")}
        </Button>
      </PageHeader>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <EditClub club={club} />
        <Periods clubId={club.id} periods={club.periods} />
      </div>
    </>
  );
}
