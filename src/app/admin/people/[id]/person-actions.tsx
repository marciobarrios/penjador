"use client";

import { useTranslations } from "next-intl";
import { setRole, setSuspended } from "@/actions/admin/people";
import { ConfirmButton } from "@/components/app/confirm-button";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";

export function PersonActions({
  id,
  username,
  role,
  isSuspended,
}: {
  id: string;
  username: string;
  role: "member" | "admin";
  isSuspended: boolean;
}) {
  const t = useTranslations("admin.person");
  const { run, pending } = useAction();
  const other = role === "admin" ? "member" : "admin";
  return (
    <>
      {/* The dialog belongs to one change: a new role brings a new one, instead of rewording it as it closes. */}
      <ConfirmButton
        key={other}
        action={() => setRole(id, other)}
        confirm={t(`role.${other}.confirm`)}
        description={t(`role.${other}.description`)}
        success={t("roleChanged")}
        title={t(`role.${other}.title`, { name: username })}
        variant="outline"
      >
        {t(`role.${other}.button`)}
      </ConfirmButton>
      {isSuspended ? (
        <Button loading={pending} onClick={() => run(() => setSuspended(id, false), { success: t("restored") })}>
          {t("restore")}
        </Button>
      ) : (
        <ConfirmButton
          action={() => setSuspended(id, true)}
          confirm={t("suspend")}
          description={t("suspendDescription")}
          success={t("suspended")}
          title={t("suspendTitle", { name: username })}
          variant="destructive-outline"
        >
          {t("suspend")}
        </ConfirmButton>
      )}
    </>
  );
}
