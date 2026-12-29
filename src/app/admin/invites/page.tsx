import { MailPlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Pager } from "@/components/admin/pager";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { pageParam } from "@/lib/admin-params";
import { adminMetadata } from "@/server/admin/guard";
import { listInvites } from "@/server/admin/invites";
import { requireAdmin } from "@/server/session";
import { CopyInvite, NewInvite, RevokeInvite } from "./invite-actions";

export const generateMetadata = (): Promise<Metadata> => adminMetadata("invites");

const badge = { open: "success", used: "secondary", expired: "warning", revoked: "error" } as const;

export default async function InvitesPage({ searchParams }: PageProps<"/admin/invites">) {
  await requireAdmin();
  const params = await searchParams;
  const [t, format, list] = await Promise.all([
    getTranslations("admin.invites"),
    getFormatter(),
    listInvites(pageParam(params)),
  ]);
  const date = (value: Date) => format.dateTime(value, { dateStyle: "medium" });
  return (
    <>
      <PageHeader description={t("description")} title={t("title")}>
        <NewInvite />
      </PageHeader>
      {list.rows.length === 0 ? (
        <EmptyState description={t("emptyDescription")} icon={MailPlusIcon} title={t("emptyTitle")} />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {list.rows.map((invite) => (
            <li className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 p-4" key={invite.code}>
              <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold">{invite.code}</span>
                  <Badge variant={badge[invite.state]}>{t(`states.${invite.state}`)}</Badge>
                  {invite.role === "admin" && <Badge variant="info">{t("roles.admin")}</Badge>}
                </p>
                {invite.note !== "" && <p className="break-words">{invite.note}</p>}
                <p className="text-muted-foreground text-sm">
                  {[
                    t("uses", { uses: invite.uses, max: invite.maxUses }),
                    invite.expiresAt === null ? t("noExpiry") : t("expires", { date: date(invite.expiresAt) }),
                    t("createdOn", {
                      date: date(invite.createdAt),
                      person: invite.createdBy === null ? t("commandLine") : `@${invite.createdBy}`,
                    }),
                  ].join(" · ")}
                </p>
                {invite.usedBy.length > 0 && (
                  <p className="text-sm">
                    {t("usedBy")}{" "}
                    {invite.usedBy.map((person, index) => (
                      <span key={person.id}>
                        {index > 0 && ", "}
                        <Link className="underline underline-offset-4" href={`/admin/people/${person.id}`}>
                          @{person.username}
                        </Link>
                      </span>
                    ))}
                  </p>
                )}
              </div>
              {invite.state === "open" && (
                <div className="flex items-center gap-2">
                  <CopyInvite code={invite.code} />
                  <RevokeInvite code={invite.code} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Pager {...list} params={params} path="/admin/invites" />
    </>
  );
}
