"use client";

import { Trash2Icon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { deleteList, setListShirt } from "@/actions/lists";
import { ConfirmButton } from "@/components/app/confirm-button";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";

export function DeleteListButton({ id }: { id: string }) {
  const t = useTranslations("social.lists");
  const common = useTranslations("common.actions");
  const router = useRouter();
  return (
    <ConfirmButton
      action={() => deleteList(id)}
      confirm={common("delete")}
      description={t("deleteBody")}
      onSuccess={() => router.push("/lists")}
      success={t("deleted")}
      title={t("deleteTitle")}
      variant="ghost"
    >
      <Trash2Icon />
      {common("delete")}
    </ConfirmButton>
  );
}

/** Takes a shirt out of one of your lists. */
export function RemoveFromList({ listId, shirtId, name }: { listId: string; shirtId: string; name: string }) {
  const t = useTranslations("social.lists");
  const { run, pending } = useAction();
  return (
    <Button
      aria-label={`${t("remove")}: ${name}`}
      loading={pending}
      onClick={() => run(() => setListShirt(listId, shirtId, false), { success: t("removed") })}
      size="sm"
      variant="ghost"
    >
      <XIcon />
      {t("removeShort")}
    </Button>
  );
}
